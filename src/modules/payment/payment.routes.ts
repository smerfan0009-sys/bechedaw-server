import { Router } from "express";

import { requireAuth } from "../../middleware/require-auth.js";

import {
  requireRole,
  requireApprovedSeller,
} from "../../middleware/require-role.js";

import {
  initiatePayment,
  verifyStripeSession,
  getMyPayments,
  getSellerPayments,
  getAdminPayments,
  getPaymentDetails,
  handleWebhook,
} from "./payment.controller.js";

import { paymentInitRateLimiter } from "../../middleware/rate-limit.js";

const router = Router();

/**
 * Stripe Webhook
 *
 * No requireAuth.
 * Stripe signature verification happens inside handleWebhook.
 */
router.post("/stripe/webhook", handleWebhook);

/**
 * Initiate Stripe Checkout
 */
router.post("/initiate", paymentInitRateLimiter, requireAuth, initiatePayment);

/**
 * Verify Stripe Checkout Session
 *
 * Only the authenticated buyer who owns the session can verify it.
 */
router.post("/verify-session", requireAuth, verifyStripeSession);

/**
 * Buyer Payment History
 */
router.get("/me", requireAuth, getMyPayments);

/**
 * Seller Payment History
 */
router.get(
  "/seller",
  requireAuth,
  requireRole("seller"),
  requireApprovedSeller,
  getSellerPayments,
);

/**
 * Admin Payment History
 */
router.get("/admin/all", requireAuth, requireRole("admin"), getAdminPayments);

/**
 * Payment Details
 */
router.get("/:id", requireAuth, getPaymentDetails);

export const paymentRouter = router;
