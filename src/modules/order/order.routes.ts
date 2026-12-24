import { Router } from "express";

import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole, requireApprovedSeller } from "../../middleware/require-role.js";
import {
  cancelOrder,
  confirmOrder,
  createOrder,
  deliverOrder,
  getMyOrders,
  getOrderDetails,
  getSellerOrders,
  shipOrder,
} from "./order.controller.js";

const router = Router();

router.use(requireAuth);

// Buyer routes
router.get("/me", getMyOrders);

router.post(
  "/",
  requireAuth,
  createOrder,
);

router.patch("/:id/cancel", cancelOrder);

router.patch("/:id/deliver", deliverOrder);

// Seller routes
router.get(
  "/seller",
  requireRole("seller"),
  requireApprovedSeller,
  getSellerOrders,
);

router.patch(
  "/:id/confirm",
  requireRole("seller"),
  requireApprovedSeller,
  confirmOrder,
);

router.patch(
  "/:id/ship",
  requireRole("seller"),
  requireApprovedSeller,
  shipOrder,
);

// Shared owner-only details route
router.get("/:id", getOrderDetails);

export const orderRouter = router;