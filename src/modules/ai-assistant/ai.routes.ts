import { Router } from "express";
import { chat } from "./ai.controller.js";
import { aiChatQuerySchema } from "./ai.validation.js";
import { validateQuery } from "../../middleware/validate.js";
import { aiRateLimiter } from "../../middleware/rate-limit.js";

const router = Router();

// AI Assistant is publicly accessible to both guests and authenticated users.
// Authentication is not required to use the AI Assistant, but the rate limiter
// still applies based on IP (for guests) or user ID (for authenticated users).

router.post(
  "/chat",
  aiRateLimiter,
  validateQuery(aiChatQuerySchema),
  chat,
);

export const aiAssistantRouter = router;