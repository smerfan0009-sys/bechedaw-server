import type { NextFunction, Request, Response } from "express";

import { sendSuccess, sendError } from "../../lib/api-response.js";
import { ServiceError } from "../../lib/http-error.js";
import { paymentService } from "./payment.service.js";

import {
  createStripeCheckoutSessionSchema,
  paymentIdParamsSchema,
} from "./payment.validation.js";

type RawBodyRequest = Request & {
  rawBody?: Buffer;
};

function getActor(req: Request) {
  if (!req.user) {
    throw new ServiceError(401, "UNAUTHORIZED", "Authentication is required");
  }

  return {
    id: req.user.id,
    role: req.user.role,
  };
}

function toRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  return {};
}

function isStripeSessionId(value: string): boolean {
  return /^cs_(test|live)_[a-zA-Z0-9]+$/.test(value);
}

/**
 * Create Stripe Checkout Session
 */
export async function initiatePayment(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const input = createStripeCheckoutSessionSchema.parse(req.body);

    const result = await paymentService.createStripeCheckoutSession(
      getActor(req),
      input.orderId,
    );

    return sendSuccess(res, result, 201);
  } catch (error) {
    return next(error);
  }
}

/**
 * Verify Stripe Checkout Session
 *
 * This endpoint must be protected by requireAuth.
 * A user can only verify their own checkout session.
 */
export async function verifyStripeSession(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const body = toRecord(req.body);
    const sessionId =
      typeof body.sessionId === "string" ? body.sessionId.trim() : "";

    if (!sessionId) {
      return sendError(
        res,
        400,
        "MISSING_SESSION_ID",
        "Stripe Checkout Session ID is required",
      );
    }

    if (!isStripeSessionId(sessionId)) {
      return sendError(
        res,
        400,
        "INVALID_SESSION_ID",
        "Invalid Stripe Checkout Session ID",
      );
    }

    const result = await paymentService.verifyStripeSession(
      getActor(req),
      sessionId,
    );

    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

/**
 * Buyer Payment History
 */
export async function getMyPayments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await paymentService.getMyPayments(getActor(req));

    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

/**
 * Seller Payment History
 */
export async function getSellerPayments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await paymentService.getSellerPayments(getActor(req));

    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

/**
 * Admin Payment History
 */
export async function getAdminPayments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await paymentService.getAdminPayments(getActor(req));

    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

/**
 * Payment Details
 */
export async function getPaymentDetails(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { id } = paymentIdParamsSchema.parse(req.params);

    const result = await paymentService.getPaymentDetails(getActor(req), id);

    return sendSuccess(res, result);
  } catch (error) {
    return next(error);
  }
}

/**
 * Stripe Webhook
 *
 * Stripe does not send user authentication.
 * Authentication is performed using the Stripe signature.
 */
export async function handleWebhook(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const signature = req.get("stripe-signature");

    if (!signature) {
      return sendError(
        res,
        400,
        "MISSING_SIGNATURE",
        "Stripe signature header is missing",
      );
    }

    const rawBody = (req as RawBodyRequest).rawBody;

    if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
      return sendError(
        res,
        400,
        "MISSING_RAW_BODY",
        "Raw request body is missing. Check Express JSON verify middleware.",
      );
    }

    const result = await paymentService.processStripeWebhookEvent(
      rawBody,
      signature,
    );

    return sendSuccess(res, result);
  } catch (error) {
    if (
      error instanceof ServiceError &&
      error.code === "INVALID_WEBHOOK_SIGNATURE"
    ) {
      return sendError(
        res,
        400,
        "INVALID_WEBHOOK_SIGNATURE",
        "Invalid Stripe webhook signature",
      );
    }

    return next(error);
  }
}
