import { z } from "zod";

export const aiChatQuerySchema = z.object({
  question: z.string().trim().min(1).max(1000, "Question too long").optional(),
  category: z.string().optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  condition: z
    .enum(["new", "used", "refurbished"])
    .optional(),
  limit: z.coerce.number().int().min(1).max(20).default(5),
});

export type AiChatQuery = z.infer<typeof aiChatQuerySchema>;

/** Error codes for AI assistant */
export const AI_ERRORS = {
  NOT_CONFIGURED: "AI_NOT_CONFIGURED",
  TIMEOUT: "AI_REQUEST_TIMEOUT",
  NETWORK: "AI_NETWORK_ERROR",
  NO_RESPONSE: "AI_NO_RESPONSE",
  RATE_LIMITED: "AI_RATE_LIMITED",
} as const;

export type AiErrorCode = typeof AI_ERRORS[keyof typeof AI_ERRORS];