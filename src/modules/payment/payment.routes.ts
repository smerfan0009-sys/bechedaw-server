import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole, requireApprovedSeller } from "../../middleware/require-role.js";
import {
  initiatePayment,
  getMyPayments,
  getSellerPayments,
  getAdminPayments,
  getPaymentDetails,
  handleSuccessCallback,
  handleFailureCallback,
  handleCancelCallback,
  handleWebhook,
} from "./payment.controller.js";
import { paymentInitRateLimiter } from "../../middleware/rate-limit.js";

const router = Router();

// Raw body middleware — preserves the raw request body
// for Stripe webhook signature verification.
// This must run BEFORE express.json() in app.ts.
function rawBodyMiddleware(req: any, res: any, next: any) {
  let chunks: any[] = [];
  req.on("data", (chunk: any) => {
    chunks.push(chunk);
  });
  req.on("end", () => {
    req.rawBody = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
    next();
  });
}

// SSLCommerz public callbacks — kept for backward compatibility
// These are publicly accessible so the gateway can call them without a user session.
// These are NOT rate-limited so gateway notifications always get through.
router.post("/sslcommerz/success", handleSuccessCallback);
router.post("/sslcommerz/fail", handleFailureCallback);
router.post("/sslcommerz/cancel", handleFailureCallback);
router.post("/sslcommerz/ipn", handleFailureCallback);

// Stripe webhook route — verifies signature using raw body
// This route depends on the rawBodyMiddleware being registered
// in app.ts before express.json(). The raw body is stored on req.rawBody.
router.post("/stripe/webhook", requireAuth, rawBodyMiddleware, handleWebhook);

// Protected routes — require authentication
// Payment initiation creates a Stripe Checkout Session
router.post(
  "/initiate",
  paymentInitRateLimiter,
  requireAuth,
  initiatePayment,
);

// Buyer dashboard payment history
router.get("/me", requireAuth, getMyPayments);

// Seller dashboard payments
router.get(
  "/seller",
  requireAuth,
  requireRole("seller"),
  requireApprovedSeller,
  getSellerPayments,
);

// Admin dashboard all payments
router.get("/admin/all", requireAuth, requireRole("admin"), getAdminPayments);

// Payment details
router.get("/:id", requireAuth, getPaymentDetails);

// Export the router
export const paymentRouter = router;