import type { NextFunction, Request, Response } from "express";

import { sendSuccess } from "../../lib/api-response.js";

import { reviewService } from "./review.service.js";

// Public: Homepage testimonials.
export async function getPublicReviews(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 6);

    const result = await reviewService.getPublicReviews({
      page,
      limit,
    });

    return res.status(200).json({
      success: true,
      data: result.reviews,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

// Admin: Get reviews.
export async function getAdminReviews(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 10);

    const search = typeof req.query.search === "string" ? req.query.search : "";

    const result = await reviewService.getAdminReviews({
      page,
      limit,
      search,
    });

    return res.status(200).json({
      success: true,
      data: result.reviews,
      meta: result.meta,
    });
  } catch (error) {
    next(error);
  }
}

// Admin: Delete review.
export async function deleteAdminReview(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const reviewId = req.params.id;

    if (typeof reviewId !== "string") {
      throw new Error("Invalid review ID parameter");
    }

    const result = await reviewService.deleteAdminReview(reviewId);

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

// Authenticated: Create review.
export async function createReview(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const review = await reviewService.createReview(req.user!.id, req.body);

    return sendSuccess(res, review, 201);
  } catch (error) {
    next(error);
  }
}

// Authenticated: Get current user's reviews.
export async function getMyReviews(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await reviewService.getMyReviews(req.user!.id);

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

// Authenticated: Get review for an order.
export async function getOrderReview(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const orderId = req.params.orderId;

    if (typeof orderId !== "string") {
      throw new Error("Invalid order ID parameter");
    }

    const result = await reviewService.getOrderReview(req.user!.id, orderId);

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

// Authenticated: Get a review by ID.
export async function getReviewById(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const reviewId = req.params.id;

    if (typeof reviewId !== "string") {
      throw new Error("Invalid review ID parameter");
    }

    const review = await reviewService.getReviewById(req.user!.id, reviewId);

    return sendSuccess(res, review);
  } catch (error) {
    next(error);
  }
}
