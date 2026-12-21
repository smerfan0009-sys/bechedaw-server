import { Router } from "express";
import { requireAuth } from "../middleware/require-auth.js";
import {
  requireApprovedSeller,
  requireRole,
} from "../middleware/require-role.js";
import { sellerApplicationRouter } from "../modules/seller-application/sa.routes.js";
import { uploadRoutes } from "../modules/upload/upload.routes";
import { userRouter } from "../modules/user/user.routes.js";
import { reviewRouter } from "../modules/review/review.routes.js";
import { orderRouter } from "../modules/order/order.routes.js";

const router = Router();

router.get("/me", requireAuth, (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

router.use("/seller-applications", sellerApplicationRouter);
router.use("/upload", uploadRoutes);
router.use("/users", userRouter);
router.use("/reviews", reviewRouter);
router.use("/orders", orderRouter);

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
