import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";
import { ServiceError } from "../../lib/http-error.js";
import { ReviewRepository } from "./review.repository.js";
function parseObjectId(value, label) {
    if (!ObjectId.isValid(value)) {
        throw new ServiceError(400, "INVALID_ID", `Invalid ${label}`);
    }
    return new ObjectId(value);
}
export class ReviewService {
    async createReview(userId, input) {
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
            throw new ServiceError(400, "ORDER_NOT_DELIVERED", "You can only review delivered orders");
        }
        if (!(order.sellerId instanceof ObjectId) ||
            !(order.listingId instanceof ObjectId)) {
            throw new ServiceError(500, "INVALID_ORDER_REFERENCE", "Order contains invalid seller or listing reference");
        }
        const existingReview = await repository.findByOrderAndReviewer(orderId, reviewerId);
        if (existingReview) {
            throw new ServiceError(409, "REVIEW_ALREADY_EXISTS", "You have already reviewed this order");
        }
        const now = new Date();
        const review = {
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
            return createdReview;
        }
        catch (error) {
            // MongoDB duplicate key protection
            if (typeof error === "object" &&
                error !== null &&
                "code" in error &&
                error.code === 11000) {
                throw new ServiceError(409, "REVIEW_ALREADY_EXISTS", "You have already reviewed this order");
            }
            throw error;
        }
    }
    async getMyReviews(userId) {
        const reviewerId = parseObjectId(userId, "user ID");
        const db = await connectDB();
        const repository = new ReviewRepository(db);
        const reviews = await repository.findByReviewer(reviewerId);
        return {
            reviews,
            total: reviews.length,
        };
    }
    async getOrderReview(userId, orderId) {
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
        const review = await repository.findByOrderAndReviewer(parsedOrderId, reviewerId);
        return {
            eligible: order.status === "delivered" && !review,
            reviewed: Boolean(review),
            review,
        };
    }
    async getReviewById(userId, reviewId) {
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
}
export const reviewService = new ReviewService();
