import type { NextFunction, Request, Response } from "express";

import { sendSuccess, sendError } from "../../lib/api-response.js";
import { ServiceError } from "../../lib/http-error.js";

import { paymentService } from "./payment.service.js";

import {
  createStripeCheckoutSessionSchema,
  paymentIdParamsSchema,
} from "./payment.validation.js";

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
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function extractFromBodyOrQuery(
  body: unknown,
  query: unknown,
  ...keys: string[]
): string {
  const bodyRecord = toRecord(body);
  const queryRecord = toRecord(query);

  for (const key of keys) {
    const bodyValue = bodyRecord[key];

    if (typeof bodyValue === "string" && bodyValue.trim()) {
      return bodyValue.trim();
    }

    const queryValue = queryRecord[key];

    if (typeof queryValue === "string" && queryValue.trim()) {
      return queryValue.trim();
    }
  }

  return "";
}

function isStripeSessionId(value: string) {
  return /^cs_(test|live)_/.test(value);
}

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
    next(error);
  }
}

export async function getMyPayments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await paymentService.getMyPayments(getActor(req));

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

export async function getSellerPayments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await paymentService.getSellerPayments(getActor(req));

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

export async function getAdminPayments(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await paymentService.getAdminPayments(getActor(req));

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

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
    next(error);
  }
}

/**
 * Stripe success return URL handler.
 * The service retrieves the Checkout Session and reconciles
 * the database if Stripe confirms that payment is complete.
 */
export async function handleSuccessCallback(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const sessionId = extractFromBodyOrQuery(
    req.body,
    req.query,
    "session_id",
    "transactionId",
  );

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

  try {
    const result = await paymentService.getStripeSessionStatus(sessionId);

    return sendSuccess(res, {
      id: result.id,
      status: result.status,
      payment_status: result.payment_status,
      amount_total: result.amount_total,
      currency: result.currency,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Failure return URL handler.
 */
export async function handleFailureCallback(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const sessionId = extractFromBodyOrQuery(
    req.body,
    req.query,
    "session_id",
    "transactionId",
  );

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

  try {
    const result = await paymentService.getStripeSessionStatus(sessionId);

    return sendSuccess(res, {
      id: result.id,
      status: result.status,
      payment_status: result.payment_status,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Cancel return URL handler.
 * This checks the Checkout Session state; it does not issue a refund
 * or mark a payment as failed merely because the customer returned here.
 */
export async function handleCancelCallback(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const sessionId = extractFromBodyOrQuery(
    req.body,
    req.query,
    "session_id",
    "transactionId",
  );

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

  try {
    const result = await paymentService.getStripeSessionStatus(sessionId);

    return sendSuccess(res, {
      id: result.id,
      status: result.status,
      payment_status: result.payment_status,
      already_cancelled: result.status === "expired",
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Stripe webhook handler.
 * Requires the original raw request body.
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

    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

    if (!Buffer.isBuffer(rawBody)) {
      return sendError(
        res,
        400,
        "MISSING_RAW_BODY",
        "Raw request body is not available for webhook verification",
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

    next(error);
  }
}
