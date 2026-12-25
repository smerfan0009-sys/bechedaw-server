import type { Request, Response, NextFunction } from "express";

import { aiService } from "./ai.service.js";

export async function chat(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await aiService.handleChat(req, res);
  } catch (error) {
    next(error);
  }
}
