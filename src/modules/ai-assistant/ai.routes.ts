import { Router } from "express";
import { chat } from "./ai.controller.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { aiChatQuerySchema } from "./ai.validation.js";
import { validateQuery } from "../../middleware/validate.js";

const router = Router();

router.use(requireAuth);

router.post(
  "/chat",
  validateQuery(aiChatQuerySchema),
  chat,
);

export const aiAssistantRouter = router;