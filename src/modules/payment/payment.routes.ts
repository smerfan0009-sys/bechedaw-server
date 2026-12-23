import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.js";
import {
  requireApprovedSeller,
  requireRole,
} from "../../middleware/require-role.js";
import {
  getAdminPayments,
  getMyPayments,
  getPaymentDetails,
  getSellerPayments,
  handleFailureCallback,
  handleIpnCallback,
  handleSuccessCallback,
  initiatePayment,
} from "./payment.controller.js";
import { paymentInitRateLimiter } from "../../middleware/rate-limit.js";

const router = Router();

// SSLCommerz public callbacks — must remain publicly accessible
// so the gateway can call them without a user session
// These are NOT rate-limited so gateway notifications always get through
router.post("/success", handleSuccessCallback);
router.post("/fail", handleFailureCallback);
router.post("/cancel", handleFailureCallback);
router.post("/ipn", handleIpnCallback);

// Protected routes — require authentication
// Payment initiation is rate-limited: 10 requests per 15 minutes
router.post(
  "/initiate",
  paymentInitRateLimiter,
  requireAuth,
  initiatePayment,
);
router.get("/me", requireAuth, getMyPayments);
router.get(
  "/seller",
  requireAuth,
  requireRole("seller"),
  requireApprovedSeller,
  getSellerPayments,
);

router.get("/admin/all", requireAuth, requireRole("admin"), getAdminPayments);
router.get("/:id", requireAuth, getPaymentDetails);

export const paymentRouter = router;
