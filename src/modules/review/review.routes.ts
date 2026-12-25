import { Router } from "express";

import { requireAuth } from "../../middleware/require-auth.js";
import { validateBody } from "../../middleware/validate.js";

import {
  createReview,
  getMyReviews,
  getOrderReview,
  getReviewById,
  getPublicReviews,
} from "./review.controller.js";

import { createReviewSchema } from "./review.validation.js";

const router = Router();

// ==========================================
// PUBLIC ROUTES
// No authentication required.
// ==========================================

router.get("/", getPublicReviews);

// ==========================================
// AUTHENTICATED USER ROUTES
// All routes below require authentication.
// ==========================================

router.use(requireAuth);

router.get("/me", getMyReviews);

router.post("/", validateBody(createReviewSchema), createReview);

router.get("/order/:orderId", getOrderReview);

router.get("/:id", getReviewById);

export const reviewRouter = router;
