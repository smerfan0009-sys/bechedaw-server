import { z } from "zod";

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid ID");

export const initiatePaymentSchema = z.object({
  orderId: objectIdSchema,
});

export const paymentIdParamsSchema = z.object({
  id: objectIdSchema,
});

export const createStripeCheckoutSessionSchema = z.object({
  orderId: objectIdSchema,
});
