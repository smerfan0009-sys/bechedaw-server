import { z } from "zod";
export const createReviewSchema = z.object({
    orderId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid order ID"),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().min(5).max(1000),
});
export const reviewIdSchema = z.object({
    id: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid review ID"),
});
export const orderIdSchema = z.object({
    orderId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid order ID"),
});
