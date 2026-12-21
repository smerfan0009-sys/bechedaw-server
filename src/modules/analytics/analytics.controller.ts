import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/api-response.js";
import {
  getAdminMetrics,
  getSellerMetrics,
  getUserMetrics,
} from "./analytics.service.js";

export async function handleAdminMetrics(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const metrics = await getAdminMetrics();
    return sendSuccess(res, metrics);
  } catch (error) {
    next(error);
  }
}

export async function handleSellerMetrics(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const metrics = await getSellerMetrics(req.user!.id);
    return sendSuccess(res, metrics);
  } catch (error) {
    next(error);
  }
}

export async function handleUserMetrics(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const metrics = await getUserMetrics(req.user!.id);
    return sendSuccess(res, metrics);
  } catch (error) {
    next(error);
  }
}
