import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.js";
import { validateBody } from "../../middleware/validate.js";

import {
  createReview,
  getMyReviews,
  getOrderReview,
  getReviewById,
} from "./review.controller.js";

import { createReviewSchema } from "./review.validation.js";

const router = Router();

router.use(requireAuth);

router.get("/me", getMyReviews);

router.post("/", validateBody(createReviewSchema), createReview);

router.get("/order/:orderId", getOrderReview);

router.get("/:id", getReviewById);

export const reviewRouter = router;
