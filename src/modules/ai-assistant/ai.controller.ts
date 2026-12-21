import type { Request, Response, NextFunction } from "express";
import { aiService } from "./ai.service.js";
import type { AiAssistantResponse, AiSuggestedListing } from "../../infrastructure/gemini/types.js";
import { AiChatQuery } from "./ai.validation.js";

export async function chat(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    await aiService.handleChat(req, res);
  } catch (error) {
    next(error);
  }
}

export type { AiAssistantResponse, AiSuggestedListing } from "../../infrastructure/gemini/types.js";