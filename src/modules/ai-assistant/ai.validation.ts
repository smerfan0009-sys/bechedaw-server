import { z } from "zod";
import { ObjectId } from "mongodb";

export const aiChatQuerySchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(1, "Question is required")
      .max(1000, "Question too long"),

    category: z
      .string()
      .trim()
      .refine((value) => ObjectId.isValid(value), "Invalid category ID")
      .optional(),

    minPrice: z.coerce.number().min(0).optional(),

    maxPrice: z.coerce.number().min(0).optional(),

    condition: z.enum(["new", "like-new", "used", "refurbished"]).optional(),

    limit: z.coerce.number().int().min(1).max(20).default(10),
  })
  .refine(
    (data) =>
      data.minPrice === undefined ||
      data.maxPrice === undefined ||
      data.minPrice <= data.maxPrice,
    {
      message: "Minimum price cannot exceed maximum price",
      path: ["maxPrice"],
    },
  );

export type AiChatQuery = z.infer<typeof aiChatQuerySchema>;

export const AI_ERRORS = {
  NOT_CONFIGURED: "AI_NOT_CONFIGURED",
  TIMEOUT: "AI_REQUEST_TIMEOUT",
  NETWORK: "AI_NETWORK_ERROR",
  NO_RESPONSE: "AI_NO_RESPONSE",
  RATE_LIMITED: "AI_RATE_LIMITED",
  UPSTREAM_ERROR: "AI_UPSTREAM_ERROR",
} as const;

export type AiErrorCode = (typeof AI_ERRORS)[keyof typeof AI_ERRORS];
