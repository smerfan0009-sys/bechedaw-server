import { Router } from "express";
import {
  handleAdminMetrics,
  handleSellerMetrics,
  handleUserMetrics,
} from "./analytics.controller.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { requireApprovedSeller } from "../../middleware/require-role.js";

const router = Router();

router.use(requireAuth);

router.get("/admin/metrics", requireRole("admin"), handleAdminMetrics);

router.get(
  "/seller/metrics",
  requireRole("seller"),
  requireApprovedSeller,
  handleSellerMetrics,
);

router.get("/user/metrics", handleUserMetrics);

export default router;
