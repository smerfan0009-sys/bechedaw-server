import { Router } from "express";
import { requireAuth } from "../middleware/require-auth.js";
import { requireAdmin } from "../middleware/require-admin.js";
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

router.get("/admin/users", requireAuth, requireAdmin, (_req, res) => {
  res.json({ success: true, data: [] });
});

router.use("/seller-applications", sellerApplicationRouter);
router.use("/upload", uploadRoutes);
router.use("/users", userRouter);
router.use("/reviews", reviewRouter);
router.use("/orders", orderRouter);
router.use("/payments", paymentRouter);
router.use("/categories", categoryRouter);
router.use("/listings", listingRouter);
router.use("/analytics", analyticsRouter);
router.use("/notifications", notificationRouter);
router.use("/ai-assistant", aiAssistantRouter);

export default router;
