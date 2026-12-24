import type { Request, Response, NextFunction } from "express";
import { ServiceError } from "../lib/http-error.js";
import { logger } from "../lib/logger.js";

export interface ServiceErrorDetails {
  code?: string;
  [key: string]: unknown;
}

/**
 * Custom error class for 404 Not Found.
 */
export class NotFoundError extends ServiceError {
  constructor(message = "Not found") {
    super(404, "NOT_FOUND", message);
    this.name = "NotFoundError";
  }
}

/**
 * Global Express error-handler middleware.
 * Catches all thrown errors, maps them to consistent { success, data, error } responses,
 * logs safely, and never exposes stack traces or secrets in production.
 */
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  let statusCode = 500;
  let code = "INTERNAL_SERVER_ERROR";
  let message = "Internal server error";
  let details: unknown = undefined;

  // 1. ServiceError — our custom application error
  if (err instanceof ServiceError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details ?? undefined;
  }
  // 2. Zod validation error (safe fallback if somehow not caught upstream)
  else if (err && typeof err === "object" && "issues" in err) {
    const zodErr = err as {
      issues?: Array<{ path?: Array<string | number>; message?: string }>;
    };
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = "Invalid request data";
    details = zodErr.issues?.map((issue) => ({
      path: Array.isArray(issue.path) ? issue.path.join(".") : "",
      message: issue.message ?? "Invalid value",
    }));
  }
  // 3. MongoDB duplicate key (error code 11000)
  else if (err && typeof err === "object" && "code" in err) {
    const mongoErr = err as { code?: number; name?: string; errmsg?: string };
    if (mongoErr.code === 11000) {
      statusCode = 409;
      code = "DUPLICATE_KEY";
      message = "Duplicate key error";
      details = mongoErr.errmsg || "Duplicate key";
    } else if (mongoErr.code === 8000 || mongoErr.name === "MongoServerError") {
      statusCode = 500;
      code = "DATABASE_ERROR";
      message = "Database error";
    }
  }
  // 4. Invalid ID / BSON cast error
  else if (err && typeof err === "object" && "message" in err) {
    const msgErr = err as { message?: string; name?: string };
    if (
      msgErr.message &&
      (msgErr.message.includes("Cast to ObjectId failed") ||
        msgErr.message.includes("ObjectId") ||
        msgErr.name === "CastError")
    ) {
      statusCode = 400;
      code = "INVALID_ID";
      message = "Invalid ID format";
    }
  }
  // 5. JSON parse error (malformed body)
  else if (
    err instanceof SyntaxError &&
    typeof (err as { status?: number }).status === "number" &&
    (err as { status?: number }).status === 400
  ) {
    statusCode = 400;
    code = "JSON_PARSE_ERROR";
    message = "Malformed JSON";
    details = err.message;
  }
  // 6. Multer / payload size errors
  else if (err && typeof err === "object" && "code" in err) {
    const payloadErr = err as { code?: string; message?: string };
    if (
      payloadErr.code === "LIMIT_FILE_SIZE" ||
      payloadErr.code === "LIMIT_PART_COUNT"
    ) {
      statusCode = 413;
      code = "PAYLOAD_TOO_LARGE";
      message = "Request payload too large";
    }
  }

  // Log the error safely (never expose stack in production)
  const logMessage = `[${req.method}] ${req.originalUrl} -> ${statusCode}: ${message} - ${String(err).substring(0, 200)}`;
  if (process.env.NODE_ENV !== "production") {
    logger.error(
      logMessage,
      err instanceof Error ? err : new Error(String(err)),
    );
  } else {
    logger.error(logMessage);
  }

  // Respond with consistent envelope
  res.status(statusCode).json({
    success: false,
    data: null,
    error: {
      code,
      message,
      ...(details !== undefined && { details }),
    },
  });
}

/**
 * 404 not-found handler for unmatched routes.
 * Must be mounted after all API routes.
 */
export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    data: null,
    error: {
      code: "NOT_FOUND",
      message: `${req.method} ${req.originalUrl} not found`,
    },
  });
}

export type { ServiceError };
