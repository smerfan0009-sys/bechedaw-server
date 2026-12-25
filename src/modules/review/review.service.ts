import { ObjectId } from "mongodb";

import { connectDB } from "../../config/db.js";
import { ServiceError } from "../../lib/http-error.js";

import type { CreateReviewInput, ReviewDoc } from "./review.model.js";

import { ReviewRepository } from "./review.repository.js";

import { notificationService } from "../notification/notification.service.js";

function parseObjectId(value: string, label: string): ObjectId {
  if (!ObjectId.isValid(value)) {
    throw new ServiceError(400, "INVALID_ID", `Invalid ${label}`);
  }

  return new ObjectId(value);
}

export class ReviewService {
  async createReview(userId: string, input: CreateReviewInput) {
    const reviewerId = parseObjectId(userId, "user ID");
    const orderId = parseObjectId(input.orderId, "order ID");

    const db = await connectDB();
    const repository = new ReviewRepository(db);

    const order = await db.collection("orders").findOne({
      _id: orderId,
      buyerId: reviewerId,
    });

    if (!order) {
      throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
    }

    if (order.status !== "delivered") {
      throw new ServiceError(
        400,
        "ORDER_NOT_DELIVERED",
        "You can only review delivered orders",
      );
    }

    if (
      !(order.sellerId instanceof ObjectId) ||
      !(order.listingId instanceof ObjectId)
    ) {
      throw new ServiceError(
        500,
        "INVALID_ORDER_REFERENCE",
        "Order contains invalid seller or listing reference",
      );
    }

    const existingReview = await repository.findByOrderAndReviewer(
      orderId,
      reviewerId,
    );

    if (existingReview) {
      throw new ServiceError(
        409,
        "REVIEW_ALREADY_EXISTS",
        "You have already reviewed this order",
      );
    }

    const now = new Date();

    const review: Omit<ReviewDoc, "_id"> = {
      orderId,
      reviewerId,
      sellerId: order.sellerId,
      listingId: order.listingId,
      rating: input.rating,
      comment: input.comment.trim(),
      createdAt: now,
      updatedAt: now,
    };

    try {
      const createdReview = await repository.create(review);

      if (!createdReview) {
        throw new ServiceError(
          500,
          "REVIEW_CREATE_FAILED",
          "Failed to create review",
        );
      }

      await notificationService.notifyReviewReceived({
        _id: createdReview._id,
        orderId: createdReview.orderId,
        reviewerId: createdReview.reviewerId,
        sellerId: createdReview.sellerId,
        rating: createdReview.rating,
      });

      return createdReview;
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000
      ) {
        throw new ServiceError(
          409,
          "REVIEW_ALREADY_EXISTS",
          "You have already reviewed this order",
        );
      }

      throw error;
    }
  }

  // Public: Homepage testimonials.
  async getPublicReviews(input: { page: number; limit: number }) {
    const page =
      Number.isInteger(input.page) && input.page > 0 ? input.page : 1;

    const limit =
      Number.isInteger(input.limit) && input.limit > 0
        ? Math.min(input.limit, 20)
        : 6;

    const db = await connectDB();
    const repository = new ReviewRepository(db);

    const result = await repository.findAllPublic({
      page,
      limit,
    });

    return {
      reviews: result.reviews,
      meta: {
        page,
        limit,
        total: result.total,
        pages: Math.ceil(result.total / limit),
      },
    };
  }

  async getMyReviews(userId: string) {
    const reviewerId = parseObjectId(userId, "user ID");

    const db = await connectDB();
    const repository = new ReviewRepository(db);

    const reviews = await repository.findByReviewer(reviewerId);

    return {
      reviews,
      total: reviews.length,
    };
  }

  async getOrderReview(userId: string, orderId: string) {
    const reviewerId = parseObjectId(userId, "user ID");

    const parsedOrderId = parseObjectId(orderId, "order ID");

    const db = await connectDB();

    const order = await db.collection("orders").findOne({
      _id: parsedOrderId,
      buyerId: reviewerId,
    });

    if (!order) {
      throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
    }

    const repository = new ReviewRepository(db);

    const review = await repository.findByOrderAndReviewer(
      parsedOrderId,
      reviewerId,
    );

    return {
      eligible: order.status === "delivered" && !review,
      reviewed: Boolean(review),
      review,
    };
  }

  async getReviewById(userId: string, reviewId: string) {
    const reviewerId = parseObjectId(userId, "user ID");
    const id = parseObjectId(reviewId, "review ID");

    const db = await connectDB();
    const repository = new ReviewRepository(db);

    const review = await repository.findById(id);

    if (!review || !review.reviewerId.equals(reviewerId)) {
      throw new ServiceError(404, "REVIEW_NOT_FOUND", "Review not found");
    }

    return review;
  }

  async getAdminReviews(input: {
    page: number;
    limit: number;
    search?: string;
  }) {
    const page =
      Number.isInteger(input.page) && input.page > 0 ? input.page : 1;

    const limit =
      Number.isInteger(input.limit) && input.limit > 0
        ? Math.min(input.limit, 100)
        : 10;

    const search = (input.search ?? "").trim().slice(0, 100);

    const db = await connectDB();
    const repository = new ReviewRepository(db);

    const result = await repository.findAllForAdmin({
      page,
      limit,
      search,
    });

    const meta = {
      page,
      limit,
      total: result.total,
      pages: Math.max(1, Math.ceil(result.total / limit)),
    };

    return {
      reviews: result.reviews,
      meta,
    };
  }

  async deleteAdminReview(reviewId: string) {
    const id = parseObjectId(reviewId, "review ID");

    const db = await connectDB();
    const repository = new ReviewRepository(db);

    const existingReview = await repository.findById(id);

    if (!existingReview) {
      throw new ServiceError(404, "REVIEW_NOT_FOUND", "Review not found");
    }

    const deleted = await repository.deleteById(id);

    if (!deleted) {
      throw new ServiceError(
        500,
        "REVIEW_DELETE_FAILED",
        "Failed to delete review",
      );
    }

    return {
      _id: reviewId,
    };
  }
}

export const reviewService = new ReviewService();
