import { enrichAdminOrders } from "../modules/order/order.admin-data.js";
import { Router } from "express";
import { requireAuth } from "../middleware/require-auth.js";
import { requireAdmin } from "../middleware/require-admin.js";
import { connectDB } from "../config/db.js";
import { ObjectId } from "mongodb";
import * as userService from "../modules/user/user.service.js";

import { sellerApplicationRouter } from "../modules/seller-application/sa.routes.js";
import { uploadRoutes } from "../modules/upload/upload.routes.js";
import { userRouter } from "../modules/user/user.routes.js";
import { reviewRouter } from "../modules/review/review.routes.js";
import { reviewAdminRouter } from "../modules/review/review.admin.routes.js";
import { orderRouter } from "../modules/order/order.routes.js";
import categoryRouter from "../modules/category/category.routes.js";
import listingRouter from "../modules/listing/listing.routes.js";
import analyticsRouter from "../modules/analytics/analytics.routes.js";
import { notificationRouter } from "../modules/notification/notification.routes.js";
import { aiAssistantRouter } from "../modules/ai-assistant/ai.routes.js";
import { paymentRouter } from "../modules/payment/payment.routes.js";

const router = Router();

// ============================================================
// PUBLIC ROUTES (No authentication required)
// ============================================================

router.use("/categories", categoryRouter);
router.use("/listings", listingRouter);

// ============================================================
// AUTHENTICATED USER
// ============================================================

router.get("/me", requireAuth, (req, res) => {
  res.json({
    success: true,
    data: { user: req.user },
  });
});

// ============================================================
// ADMIN: USERS
// ============================================================

router.get(
  "/admin/users",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const db = await connectDB();
      const usersCollection = db.collection("user");

      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const skip = (page - 1) * limit;

      const filter: any = {};

      if (req.query.search) {
        const search = String(req.query.search);

        filter.$or = [
          { name: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } },
        ];
      }

      if (req.query.role) {
        filter.role = String(req.query.role);
      }

      if (req.query.isBanned !== undefined) {
        filter.isBanned = req.query.isBanned === "true";
      }

      const total = await usersCollection.countDocuments(filter);

      const sortKey = (req.query.sort as string) || "createdAt";
      const sortDir = Number(req.query.order) || -1;

      const docs = await usersCollection
        .find(filter)
        .sort({ [sortKey]: sortDir } as any)
        .project({
          email: 1,
          name: 1,
          role: 1,
          isBanned: 1,
          phone: 1,
          address: 1,
          sellerStatus: 1,
          createdAt: 1,
        })
        .skip(skip)
        .limit(limit)
        .toArray();

      const userRecords = docs.map((u) => ({
        _id: u._id.toString(),
        id: u.id || u._id.toString(),
        name: u.name,
        email: u.email,
        role: u.role,
        isBanned: u.isBanned,
        phone: u.phone,
        address: u.address,
        sellerStatus: u.sellerStatus,
        createdAt: u.createdAt,
      }));

      return res.json({
        success: true,
        data: userRecords,
        meta: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

// ============================================================
// ADMIN: ORDERS
// ============================================================

router.get(
  "/admin/orders",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const db = await connectDB();

      const query = (key: string) =>
        typeof req.query[key] === "string" ? (req.query[key] as string) : "";

      const page = Math.max(1, Math.floor(Number(query("page")) || 1));

      const limit = Math.min(
        100,
        Math.max(1, Math.floor(Number(query("limit")) || 10)),
      );

      const filter: Record<string, unknown> = {};

      if (query("status")) {
        filter.status = query("status");
      }

      if (query("paymentStatus")) {
        filter.paymentStatus = query("paymentStatus");
      }

      const dates: Record<string, Date> = {};

      for (const [key, operator] of [
        ["startDate", "$gte"],
        ["endDate", "$lte"],
      ]) {
        const value = query(key);

        if (!value) continue;

        const date = new Date(
          value.length === 10 && operator === "$lte"
            ? value + "T23:59:59.999Z"
            : value,
        );

        if (Number.isNaN(date.getTime())) {
          return res.status(400).json({
            success: false,
            error: {
              message: "Invalid date range",
            },
          });
        }

        dates[operator] = date;
      }

      if (Object.keys(dates).length) {
        filter.createdAt = dates;
      }

      const search = query("search").trim();

      if (search) {
        const escaped = search.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");

        const pattern = {
          $regex: escaped,
          $options: "i",
        };

        const users = await db
          .collection("user")
          .find({
            $or: [{ name: pattern }, { email: pattern }],
          })
          .project({ _id: 1 })
          .toArray();

        const ids = users.map((u) => u._id);

        const conditions: Record<string, unknown>[] = [
          { buyerId: { $in: ids } },
          { sellerId: { $in: ids } },
          { tranId: pattern },
        ];

        if (ObjectId.isValid(search)) {
          conditions.push({
            _id: new ObjectId(search),
          });
        }

        filter.$or = conditions;
      }

      const sort = ["createdAt", "amount", "status", "paymentStatus"].includes(
        query("sort"),
      )
        ? query("sort")
        : "createdAt";

      const direction = query("order") === "1" ? 1 : -1;

      const collection = db.collection("orders");

      const [total, orders] = await Promise.all([
        collection.countDocuments(filter),

        collection
          .find(filter)
          .sort({
            [sort]: direction,
            _id: -1,
          })
          .skip((page - 1) * limit)
          .limit(limit)
          .toArray(),
      ]);

      return res.json({
        success: true,
        data: await enrichAdminOrders(orders, db),
        meta: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit),
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

// ============================================================
// ADMIN: BAN / UNBAN USERS
// ============================================================

router.patch(
  "/admin/users/:id/ban",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const adminId = req.user!.id;

      const userId = Array.isArray(req.params.id)
        ? req.params.id[0]
        : req.params.id;

      const result = await userService.banUser(adminId, userId);

      return res.json({
        success: true,
        data: { user: result },
        message: "User has been banned",
      });
    } catch (error) {
      next(error);
    }
  },
);

router.patch(
  "/admin/users/:id/unban",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const adminId = req.user!.id;

      const userId = Array.isArray(req.params.id)
        ? req.params.id[0]
        : req.params.id;

      const result = await userService.unbanUser(adminId, userId);

      return res.json({
        success: true,
        data: { user: result },
        message: "User has been unbanned",
      });
    } catch (error) {
      next(error);
    }
  },
);

// ============================================================
// ADMIN: SUSPEND / UNSUSPEND SELLERS
// ============================================================

router.post(
  "/admin/sellers/:id/suspend",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const adminId = req.user!.id;

      const userId = Array.isArray(req.params.id)
        ? req.params.id[0]
        : req.params.id;

      const result = await userService.suspendSeller(adminId, userId);

      return res.json({
        success: true,
        data: { user: result },
        message: "Seller account has been suspended",
      });
    } catch (error) {
      next(error);
    }
  },
);

router.post(
  "/admin/sellers/:id/unsuspend",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const adminId = req.user!.id;

      const userId = Array.isArray(req.params.id)
        ? req.params.id[0]
        : req.params.id;

      const result = await userService.unsuspendSeller(adminId, userId);

      return res.json({
        success: true,
        data: { user: result },
        message: "Seller account has been unsuspended",
      });
    } catch (error) {
      next(error);
    }
  },
);

// ============================================================
// ADMIN: ORDER REFUND
// ============================================================

router.post(
  "/admin/orders/:id/refund",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const db = await connectDB();

      const ordersCollection = db.collection("orders");
      const paymentsCollection = db.collection("payments");

      const id =
        typeof req.params.id === "string" ? req.params.id : req.params.id[0];

      if (!ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          error: {
            code: "INVALID_ORDER_ID",
            message: "Invalid order ID",
          },
        });
      }

      const order = await ordersCollection.findOne({
        _id: new ObjectId(id),
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          error: {
            code: "ORDER_NOT_FOUND",
            message: "Order not found",
          },
        });
      }

      const payment = await paymentsCollection.findOne({
        orderId: new ObjectId(order._id),
      });

      if (!payment) {
        return res.status(404).json({
          success: false,
          error: {
            code: "PAYMENT_NOT_FOUND",
            message: "No payment record found for this order",
          },
        });
      }

      if (order.status === "delivered") {
        return res.status(400).json({
          success: false,
          error: {
            code: "REFUND_FAILED",
            message: "Order cannot be refunded (already delivered)",
          },
        });
      }

      if (order.refundId) {
        return res.status(400).json({
          success: false,
          error: {
            code: "REFUND_IN_PROGRESS",
            message: "Refund already in progress for this order",
          },
        });
      }

      if (payment.status !== "paid" && payment.status !== "pending") {
        return res.status(400).json({
          success: false,
          error: {
            code: "REFUND_FAILED",
            message: "Order payment is not in a refundable state",
          },
        });
      }

      const refundId = `refund_${order._id.toString()}_${Date.now()}`;

      const orderResult = await ordersCollection.updateOne(
        {
          _id: new ObjectId(id),
          refundId: null,
          status: { $ne: "delivered" },
        },
        {
          $set: {
            refundId,
            refundRequestedAt: new Date(),
            updatedAt: new Date(),
          },
        },
      );

      if (orderResult.matchedCount === 0) {
        return res.status(409).json({
          success: false,
          data: null,
          error: {
            code: "REFUND_EXISTS",
            message: "A refund has already been requested",
          },
        });
      }

      await paymentsCollection.updateOne(
        { _id: payment._id },
        {
          $set: {
            refundId,
            refundRequestedAt: new Date(),
            updatedAt: new Date(),
          },
        },
      );

      return res.json({
        success: true,
        data: {
          _id: order._id.toString(),
          tranId: order.tranId,
          paymentId: payment.transactionId,
          refundId,
          status: order.status,
          note: "Refund initiated - pending payment provider confirmation",
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

// ============================================================
// FEATURE ROUTERS
// ============================================================

router.use("/orders", orderRouter);
router.use("/reviews", reviewRouter);
router.use("/payments", paymentRouter);
router.use("/analytics", analyticsRouter);

router.use("/seller-applications", sellerApplicationRouter);
router.use("/upload", uploadRoutes);
router.use("/notifications", notificationRouter);
router.use("/ai", aiAssistantRouter);

// ============================================================
// ADMIN REVIEW ROUTES
// GET    /api/admin/reviews
// DELETE /api/admin/reviews/:id
// ============================================================

router.use("/admin", reviewAdminRouter);

// ============================================================
// AUTHENTICATED USER ROUTES — MUST REMAIN LAST
// ============================================================

// userRouter has router.use(requireAuth), so mounting it at "/"
// before public/feature routers would block unauthenticated requests.
// Keep it last to protect /me routes without intercepting other routes.

router.use("/", userRouter);

export default router;
