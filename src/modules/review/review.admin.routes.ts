import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";

import { getAdminReviews, deleteAdminReview } from "./review.controller.js";

const router = Router();

// Only authenticated admins can access these endpoints.
router.use(requireAuth, requireRole("admin"));

router.get("/reviews", getAdminReviews);

router.delete("/reviews/:id", deleteAdminReview);

export const reviewAdminRouter = router;
