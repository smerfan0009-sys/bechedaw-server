import type { NextFunction, Request, Response } from "express";
import { sendSuccess } from "../../lib/api-response.js";
import { paymentService } from "./payment.service.js";
import {
  initiatePaymentSchema,
  paymentIdParamsSchema,
} from "./payment.validation.js";

function getActor(req: Request) {
  return { id: req.user!.id, role: req.user!.role };
}

export async function initiatePayment(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const input = initiatePaymentSchema.parse(req.body);
    const result = await paymentService.initiatePayment(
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

function extractFromBodyOrQuery<T>(body: unknown, query: unknown, key: string): string {
  const record = body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {};
  const value = record[key];
  if (typeof value === "string" && value.trim()) return value.trim();
  const qRecord = query && typeof query === "object" && !Array.isArray(query)
    ? (query as Record<string, unknown>)
    : {};
  const qValue = qRecord[key];
  if (typeof qValue === "string" && qValue.trim()) return qValue.trim();
  return "";
}

export async function handleSuccessCallback(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const transactionId = extractFromBodyOrQuery(req.body, (req as any).query, "tran_id");
    const validationId = extractFromBodyOrQuery(req.body, (req as any).query, "val_id");

    if (!transactionId || !validationId) {
      throw new Error(
        "SSLCommerz callback missing tran_id and/or val_id. Body keys: " +
          Object.keys(req.body ?? {}).join(", ") +
          ", Query keys: " + Object.keys((req as any).query ?? {}).join(", "),
      );
    }

    // Build merged payload so the service can find tran_id/val_id in either
    // body or query params (SSLCommerz may send data in either format)
    const mergedBody = {
      ...(req.body ?? {}),
      ...((req as any).query ?? {}),
    };

    const result = await paymentService.handleSuccessCallback(mergedBody);
    return res.redirect(
      303,
      paymentService.getClientResultUrl("success", result.transactionId),
    );
  } catch (error) {
    next(error);
  }
}

export async function handleFailureCallback(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // Extract transaction ID from body or query params (SSLCommerz may send
    // callback data as form-encoded body or as query parameters)
    const transactionId = extractFromBodyOrQuery(
      req.body,
      (req as any).query,
      "tran_id",
    );

    if (!transactionId) {
      throw new Error(
        "SSLCommerz failure/cancel callback missing tran_id. Body keys: " +
          Object.keys(req.body ?? {}).join(", ") +
          ", Query keys: " + Object.keys((req as any).query ?? {}).join(", "),
      );
    }

    // Build a merged payload so the service can find tran_id
    const mergedBody = {
      ...(req.body ?? {}),
      ...((req as any).query ?? {}),
    };

    const result = await paymentService.handleFailureOrCancelCallback(
      mergedBody,
    );
    return res.redirect(
      303,
      paymentService.getClientResultUrl(
        result.status === "paid" ? "success" : result.status,
        result.transactionId,
      ),
    );
  } catch (error) {
    next(error);
  }
}

export async function handleIpnCallback(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // Extract transaction ID from body or query params
    const transactionId = extractFromBodyOrQuery(
      req.body,
      (req as any).query,
      "tran_id",
    );

    if (!transactionId) {
      throw new Error(
        "SSLCommerz IPN callback missing tran_id. Body keys: " +
          Object.keys(req.body ?? {}).join(", ") +
          ", Query keys: " + Object.keys((req as any).query ?? {}).join(", "),
      );
    }

    // Build a merged payload so the service can find tran_id
    const mergedBody = {
      ...(req.body ?? {}),
      ...((req as any).query ?? {}),
    };

    const result = await paymentService.handleIpn(mergedBody);
    return sendSuccess(res, {
      received: true,
      transactionId: result.transactionId,
    });
  } catch (error) {
    next(error);
  }
}
