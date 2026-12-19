import { Router } from "express";
import { requireAuth } from "../middleware/require-auth.js";
import {
  requireApprovedSeller,
  requireRole,
} from "../middleware/require-role.js";
import { sellerApplicationRouter } from "../modules/seller-application/sa.routes.js";
import { uploadRoutes } from "../modules/upload/upload.routes";

const router = Router();

router.get("/me", requireAuth, (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

router.use("/seller-applications", sellerApplicationRouter);
router.use("/upload", uploadRoutes);

router.post(
  "/listings",
  requireAuth,
  requireRole("seller"),
  requireApprovedSeller,
  (req, res) => {
    res.json({ success: true, message: "Listing route authorized" });
  },
);

router.get("/admin/users", requireAuth, requireRole("admin"), (req, res) => {
  res.json({ success: true, data: [] });
});

export default router;
