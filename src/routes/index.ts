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
import { orderRouter } from "../modules/order/order.routes.js";
import categoryRouter from "../modules/category/category.routes.js";
import listingRouter from "../modules/listing/listing.routes.js";
import analyticsRouter from "../modules/analytics/analytics.routes.js";
import { notificationRouter } from "../modules/notification/notification.routes.js";
import { aiAssistantRouter } from "../modules/ai-assistant/ai.routes.js";
import { paymentRouter } from "../modules/payment/payment.routes.js";

const router = Router();

router.get("/me", requireAuth, (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

router.get(
  "/admin/users",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const db = await connectDB();
      const usersCollection = db.collection("user");

      // Parse query parameters
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const skip = (page - 1) * limit;

      // Build filter
      const filter: any = {};

      // Search by name or email
      if (req.query.search) {
        const search = String(req.query.search);
        filter.$or = [
          { name: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } },
        ];
      }

      // Filter by role
      if (req.query.role) {
        filter.role = String(req.query.role);
      }

      // Filter by account status (isBanned)
      if (req.query.isBanned !== undefined) {
        filter.isBanned = req.query.isBanned === "true";
      }

      // Calculate total and fetch users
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

      // Serialize - never return passwords, password hashes, tokens, or sensitive authentication fields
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

router.get(
  "/admin/orders",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const db = await connectDB();
      const ordersCollection = db.collection("order");

      // Parse query parameters
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const skip = (page - 1) * limit;

      // Build filter
      const filter: any = {};

      // Search by order ID, buyer email, or seller email
      if (req.query.search) {
        const search = String(req.query.search);
        filter.$or = [
          { tranId: { $regex: search } },
          { buyerEmail: { $regex: search, $options: "i" } },
          { sellerEmail: { $regex: search, $options: "i" } },
        ];
      }

      // Filter by status
      if (req.query.status) {
        filter.status = req.query.status;
      }

      // Filter by payment status
      if (req.query.paymentStatus) {
        filter.paymentStatus = req.query.paymentStatus;
      }

      // Date range filtering
      if (req.query.startDate || req.query.endDate) {
        filter.createdAt = {};
        if (req.query.startDate) {
          filter.createdAt.$gte = new Date(String(req.query.startDate));
        }
        if (req.query.endDate) {
          filter.createdAt.$lte = new Date(String(req.query.endDate));
        }
      }

      // Calculate total and fetch orders
      const total = await ordersCollection.countDocuments(filter);
      const sortKey = (req.query.sort as string) || "createdAt";
      const sortDir = Number(req.query.order) || -1;
      const docs = await ordersCollection
        .find(filter)
        .sort({ [sortKey]: sortDir } as any)
        .skip(skip)
        .limit(limit)
        .toArray();

      // Serialize - never return sensitive fields, include required fields
      const orderRecords = docs.map((o) => ({
        _id: o._id.toString(),
        tranId: o.tranId || o._id.toString().slice(-6),
        buyerEmail: o.buyerEmail,
        sellerEmail: o.sellerEmail,
        amount: o.amount,
        status: o.status,
        paymentStatus: o.paymentStatus,
        createdAt: o.createdAt,
      }));

      return res.json({
        success: true,
        data: orderRecords,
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

router.patch(
  "/admin/users/:id/ban",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const adminId = req.user!.id;
      // Express passes req.params.id as string | string[], take the first element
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
      // Express passes req.params.id as string | string[], take the first element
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

router.post(
  "/admin/sellers/:id/suspend",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const adminId = req.user!.id;
      // Express passes req.params.id as string | string[], take the first element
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
      // Express passes req.params.id as string | string[], take the first element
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

router.get(
  "/admin/reviews",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const db = await connectDB();
      const reviewsCollection = db.collection("review");

      // Parse query parameters
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const skip = (page - 1) * limit;

      // Build filter
      const filter: any = {};

      // Search by reviewer name, comment, or listing title
      if (req.query.search) {
        const search = String(req.query.search);
        filter.$or = [
          { reviewerName: { $regex: search, $options: "i" } },
          { comment: { $regex: search, $options: "i" } },
          { listingTitle: { $regex: search, $options: "i" } },
        ];
      }

      // Calculate total and fetch reviews
      const total = await reviewsCollection.countDocuments(filter);
      const sortKey = (req.query.sort as string) || "createdAt";
      const sortDir = Number(req.query.order) || -1;
      const docs = await reviewsCollection
        .find(filter)
        .sort({ [sortKey]: sortDir } as any)
        .skip(skip)
        .limit(limit)
        .toArray();

      // Serialize - never return sensitive fields
      const reviewRecords = docs.map((r) => ({
        _id: r._id.toString(),
        reviewerName: r.reviewerName,
        rating: r.rating,
        comment: r.comment,
        listingTitle: r.listingTitle,
        createdAt: r.createdAt,
      }));

      return res.json({
        success: true,
        data: reviewRecords,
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

router.post(
  "/admin/orders/:id/refund",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const db = await connectDB();
      const ordersCollection = db.collection("order");
      const paymentsCollection = db.collection("payments");

      const id =
        typeof req.params.id === "string" ? req.params.id : req.params.id[0];
      if (!ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          error: { code: "INVALID_ORDER_ID", message: "Invalid order ID" },
        });
      }

      // Check order exists
      const order = await ordersCollection.findOne({ _id: new ObjectId(id) });
      if (!order) {
        return res.status(404).json({
          success: false,
          error: { code: "ORDER_NOT_FOUND", message: "Order not found" },
        });
      }

      // Check associated payment record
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

      // Cannot refund if already delivered
      if (order.status === "delivered") {
        return res.status(400).json({
          success: false,
          error: {
            code: "REFUND_FAILED",
            message: "Order cannot be refunded (already delivered)",
          },
        });
      }

      // Check for existing pending refund (duplicate prevention)
      if (order.refundId) {
        return res.status(400).json({
          success: false,
          error: {
            code: "REFUND_IN_PROGRESS",
            message: "Refund already in progress for this order",
          },
        });
      }

      // Cannot refund if payment is not paid or pending
      if (payment.status !== "paid" && payment.status !== "pending") {
        return res.status(400).json({
          success: false,
          error: {
            code: "REFUND_FAILED",
            message: "Order payment is not in a refundable state",
          },
        });
      }

      // Generate unique refund ID
      const refundId = `refund_${order._id.toString()}_${Date.now()}`;

      // Atomic conditional update: claim refund only if no refund in progress and order not delivered
      // This prevents race conditions where concurrent requests both pass the refundId check
      const orderResult = await ordersCollection.updateOne(
        {
          _id: new ObjectId(id),
          refundId: undefined,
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
        // Determine why the update didn't match using the initially-fetched order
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
        // No order found (should not happen since we checked above, but fallback)
        return res.status(404).json({
          success: false,
          error: {
            code: "ORDER_NOT_FOUND",
            message: "Order not found during update",
          },
        });
      }

      // Update payment: set refund tracking fields (do NOT set status to "refunded" before provider confirmation)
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

      // Return data indicating refund was initiated and is pending provider confirmation
      return res.json({
        success: true,
        data: {
          _id: order._id.toString(),
          tranId: order.tranId,
          paymentId: payment.transactionId,
          refundId,
          status: order.status, // Preserve current order status (not "refunded")
          note: "Refund initiated - pending payment provider confirmation",
        },
      });
    } catch (error) {
      next(error);
    }
  },
);

router.delete(
  "/admin/reviews/:id",
  requireAuth,
  requireAdmin,
  async (req, res, next) => {
    try {
      const db = await connectDB();
      const reviewsCollection = db.collection("review");

      const id =
        typeof req.params.id === "string" ? req.params.id : req.params.id[0];
      if (!ObjectId.isValid(id)) {
        return res.status(400).json({
          success: false,
          error: { code: "INVALID_REVIEW_ID", message: "Invalid review ID" },
        });
      }

      const result = await reviewsCollection.deleteOne({
        _id: new ObjectId(id),
      });

      if (result.deletedCount === 0) {
        return res.status(404).json({
          success: false,
          error: { code: "REVIEW_NOT_FOUND", message: "Review not found" },
        });
      }

      return res.json({ success: true, data: { _id: id } });
    } catch (error) {
      next(error);
    }
  },
);

// Composed routers — mounted after direct routes to avoid conflicts
router.use("/", userRouter);

router.use("/orders", orderRouter);
router.use("/reviews", reviewRouter);
router.use("/payments", paymentRouter);
router.use("/listings", listingRouter);
router.use("/categories", categoryRouter);
router.use("/analytics", analyticsRouter);

router.use("/seller-applications", sellerApplicationRouter);
router.use("/upload", uploadRoutes);
router.use("/notifications", notificationRouter);
router.use("/ai", aiAssistantRouter);

export default router;
