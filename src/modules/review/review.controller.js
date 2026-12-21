import { sendSuccess } from "../../lib/api-response.js";
import { reviewService } from "./review.service.js";
export async function createReview(req, res, next) {
    try {
        const review = await reviewService.createReview(req.user.id, req.body);
        return sendSuccess(res, review, 201);
    }
    catch (error) {
        next(error);
    }
}
export async function getMyReviews(req, res, next) {
    try {
        const result = await reviewService.getMyReviews(req.user.id);
        return sendSuccess(res, result);
    }
    catch (error) {
        next(error);
    }
}
export async function getOrderReview(req, res, next) {
    try {
        const orderId = req.params.orderId;
        if (typeof orderId !== "string") {
            throw new Error("Invalid order ID parameter");
        }
        const result = await reviewService.getOrderReview(req.user.id, orderId);
        return sendSuccess(res, result);
    }
    catch (error) {
        next(error);
    }
}
export async function getReviewById(req, res, next) {
    try {
        const reviewId = req.params.id;
        if (typeof reviewId !== "string") {
            throw new Error("Invalid review ID parameter");
        }
        const review = await reviewService.getReviewById(req.user.id, reviewId);
        return sendSuccess(res, review);
    }
    catch (error) {
        next(error);
    }
}
