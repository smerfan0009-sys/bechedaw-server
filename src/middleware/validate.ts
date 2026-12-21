import type { RequestHandler } from "express";
import type { ZodType } from "zod";

function sendValidationError(
  res: import("express").Response,
  result: { error: { flatten: () => unknown } },
) {
  res.status(400).json({
    success: false,
    data: null,
    error: {
      code: "VALIDATION_ERROR",
      message: "Invalid request data",
      details: result.error.flatten(),
    },
  });
}

export function validateBody(schema: ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);

    if (!result.success) {
      sendValidationError(res, result);
      return;
    }

    req.body = result.data;
    next();
  };
}

export function validateQuery(schema: ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.query);

    if (!result.success) {
      sendValidationError(res, result);
      return;
    }

    req.query = result.data as typeof req.query;
    next();
  };
}

export function validateParams(schema: ZodType): RequestHandler {
  return (req, res, next) => {
    const result = schema.safeParse(req.params);

    if (!result.success) {
      sendValidationError(res, result);
      return;
    }

    req.params = result.data as typeof req.params;
    next();
  };
}
