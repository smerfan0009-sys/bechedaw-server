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
    const result = await paymentService.initiatePayment(getActor(req), input.orderId);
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

export async function handleSuccessCallback(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await paymentService.handleSuccessCallback(req.body);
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
    const result = await paymentService.handleFailureOrCancelCallback(req.body);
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
    const result = await paymentService.handleIpn(req.body);
    return sendSuccess(res, { received: true, transactionId: result.transactionId });
  } catch (error) {
    next(error);
  }
}
