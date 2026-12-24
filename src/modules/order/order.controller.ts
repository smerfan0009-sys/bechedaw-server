import { ObjectId } from "mongodb";
import { parseOrderPage } from "./order.pagination.js";
import type { NextFunction, Request, Response } from "express";

import { sendSuccess, sendError } from "../../lib/api-response.js";
import { orderService } from "./order.service.js";

function getParamId(value: string | string[]): string {
  const id = Array.isArray(value) ? value[0] : value;

  if (!id) {
    throw new Error("Order ID is required.");
  }

  return id;
}

function parseObjectId(value: string, label: string): ObjectId {
  if (!ObjectId.isValid(value)) {
    throw new Error(`Invalid ${label}`);
  }
  return new ObjectId(value);
}

export async function createOrder(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { listingId, shippingAddress } = (req.body ?? {}) as {
      listingId?: string;
      shippingAddress?: Record<string, unknown>;
    };

    if (!listingId) {
      return sendError(
        res,
        400,
        "LISTING_ID_REQUIRED",
        "Listing ID is required",
      );
    }

    const order = await orderService.createOrder(
      {
        id: req.user!.id,
        role: req.user!.role,
      },
      parseObjectId(listingId, "listing ID"),
      shippingAddress ?? {},
    );

    return sendSuccess(res, order, 201);
  } catch (error) {
    next(error);
  }
}

export async function getMyOrders(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await orderService.getMyOrders(
      {
        id: req.user!.id,
        role: req.user!.role,
      },
      parseOrderPage(req.query),
    );

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

export async function getSellerOrders(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const result = await orderService.getSellerOrders(
      {
        id: req.user!.id,
        role: req.user!.role,
      },
      parseOrderPage(req.query),
    );

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

export async function getOrderDetails(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const order = await orderService.getOrderDetails(
      {
        id: req.user!.id,
        role: req.user!.role,
      },
      getParamId(req.params.id),
    );

    return sendSuccess(res, order);
  } catch (error) {
    next(error);
  }
}

export async function confirmOrder(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const order = await orderService.confirmOrder(
      {
        id: req.user!.id,
        role: req.user!.role,
      },
      getParamId(req.params.id),
    );

    return sendSuccess(res, order);
  } catch (error) {
    next(error);
  }
}

export async function shipOrder(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const order = await orderService.shipOrder(
      {
        id: req.user!.id,
        role: req.user!.role,
      },
      getParamId(req.params.id),
    );

    return sendSuccess(res, order);
  } catch (error) {
    next(error);
  }
}

export async function deliverOrder(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const order = await orderService.deliverOrder(
      {
        id: req.user!.id,
        role: req.user!.role,
      },
      getParamId(req.params.id),
    );

    return sendSuccess(res, order);
  } catch (error) {
    next(error);
  }
}

export async function cancelOrder(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const order = await orderService.cancelOrder(
      {
        id: req.user!.id,
        role: req.user!.role,
      },
      getParamId(req.params.id),
    );

    return sendSuccess(res, order);
  } catch (error) {
    next(error);
  }
}
