import { Router } from "express";
import { chat } from "./ai.controller.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { aiChatQuerySchema } from "./ai.validation.js";
import { validateQuery } from "../../middleware/validate.js";
import { aiRateLimiter } from "../../middleware/rate-limit.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/chat",
  aiRateLimiter,
  validateQuery(aiChatQuerySchema),
  chat,
);

export const aiAssistantRouter = router;