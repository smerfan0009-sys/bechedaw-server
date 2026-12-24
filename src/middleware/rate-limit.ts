import type { Request, Response, NextFunction } from "express";
import type { AuthContextUser } from "../types/express.js";

// ============================================================
// In-memory rate limiter state
// Key: "ip:USER_ID" or "ip:IP_ADDRESS"
// Value: { count: number, windowStart: number }
// ===========================================================

interface RateLimitState {
  count: number;
  windowStart: number;
}

// Track maximum keys to prevent unbounded growth
const MAX_KEYS = 10000;

// ============================================================
// Rate limit middleware factory
// Creates middleware with configurable limits.
// ============================================================

export interface RateLimitConfig {
  /** Maximum number of requests allowed */
  max: number;
  /** Time window in milliseconds */
  windowMs: number;
  /** Error message when limit exceeded */
  message?: string;
  /** Header name for remaining count (default: "RateLimit-Remaining") */
  remainingHeader?: string;
  /** Header name for reset time (default: "RateLimit-Reset") */
  resetHeader?: string;
  /** Header name for limit (default: "RateLimit-Limit") */
  limitHeader?: string;
  /** whether to skip rate limiting for authenticated admin/health paths */
  skip?: (req: Request) => boolean;
}

/**
 * Creates rate limit middleware with the given configuration.
 * 
 * @param config - Rate limit configuration
 * @returns Express middleware function
 */
export function rateLimit(config: RateLimitConfig) {
  const {
    max,
    windowMs = 60 * 1000, // default 1 minute
    message = "Too many requests, please try again later.",
    remainingHeader = "RateLimit-Remaining",
    resetHeader = "RateLimit-Reset",
    limitHeader = "RateLimit-Limit",
    skip,
  } = config;

  // In-memory store: Map of key -> { count, windowStart }
  // Note: In production with multiple instances, use Redis or similar.
  const store = new Map<string, RateLimitState>();

  return function (
    req: Request,
    res: Response,
    next: NextFunction,
  ): void {
    // Allow skipping (e.g., health checks, payment webhook re-delivery)
    if (skip && skip(req)) {
      return next();
    }

    // Determine the rate limit key
    // Priority: authenticated user ID > connection IP
    let key: string;

    if (req.user && (req.user as AuthContextUser).id) {
      const userId = (req.user as AuthContextUser).id;
      key = `user:${userId}`;
    } else {
      // Use IP address; avoid trusting arbitrary forwarded headers
      const ip =
        req.ip ||
        (req as any)?.connection?.remoteAddress ||
        (req as any)?.socket?.remoteAddress ||
        "unknown";
      key = `ip:${ip}`;
    }

    // Bounded store: evict oldest entries if we exceed max keys
    if (store.size >= MAX_KEYS) {
      // Remove entries older than 2 windows ago
      const now = Date.now();
      for (const [k, v] of store.entries()) {
        if (now - v.windowStart > windowMs * 2) {
          store.delete(k);
          if (store.size <= MAX_KEYS / 2) break;
        }
      }
    }

    const entry = store.get(key);

    if (entry) {
      const age = Date.now() - entry.windowStart;

      if (age < windowMs) {
        // Still within the same window
        entry.count++;

        const remaining = Math.max(0, max - entry.count);

        // Reset window if we've exceeded
        if (remaining < 0) {
          // Send 429
          res.setHeader(limitHeader, String(max));
          res.setHeader(remainingHeader, "0");
          // Calculate reset time
          const resetTime = entry.windowStart + windowMs;
          res.setHeader(resetHeader, String(resetTime));
          res.status(429).json({
            success: false,
            data: null,
            error: {
              code: "RATE_LIMIT_EXCEEDED",
              message: message,
            },
          });
          return;
        }

        res.setHeader(limitHeader, String(max));
        res.setHeader(remainingHeader, String(remaining));
        res.setHeader(
          resetHeader,
          String(entry.windowStart + windowMs),
        );
        next();
        return;
      } else {
        // Window expired, start fresh
        entry.count = 1;
        entry.windowStart = Date.now();
        res.setHeader(limitHeader, String(max));
        res.setHeader(remainingHeader, String(max - 1));
        res.setHeader(resetHeader, String(entry.windowStart + windowMs));
        next();
        return;
      }
    } else {
      // First request in this window
      store.set(key, { count: 1, windowStart: Date.now() });

      res.setHeader(limitHeader, String(max));
      res.setHeader(remainingHeader, String(max - 1));
      res.setHeader(resetHeader, String(Date.now() + windowMs));
      next();
      return;
    }
  };
}

// ============================================================
// Pre-configured rate limit middlewares for Bechedaw endpoint categories
// ============================================================

/**
 * Rate limit for authentication routes (BetterAuth endpoints).
 * 10 requests per 15 minutes.
 */
export const authRateLimiter = rateLimit({
  max: 10,
  windowMs: 15 * 60 * 1000, // 15 minutes
  message: "Too many authentication attempts, please try again later.",
  skip: (req) => {
    // Skip for BetterAuth callback routes (they come from the auth provider)
    const url = req.originalUrl || "";
    return url.startsWith("/api/auth/callback") || url.startsWith("/api/auth/reset");
  },
});

/**
 * Rate limit for AI assistant chat endpoint.
 * 20 requests per minute.
 */
export const aiRateLimiter = rateLimit({
  max: 20,
  windowMs: 60 * 1000, // 1 minute
  message: "Too many AI assistant requests, please try again later.",
  // Skip for health checks
  skip: (req) => {
    const url = req.originalUrl || "";
    return url === "/api/health";
  },
});

/**
 * Rate limit for payment initiation endpoint.
 * 10 requests per 15 minutes.
 */
export const paymentInitRateLimiter = rateLimit({
  max: 10,
  windowMs: 15 * 60 * 1000, // 15 minutes
  message: "Too many payment initiation requests, please try again later.",
  // Do NOT skip payment init - protect it properly
});

/**
 * Rate limit for general API endpoints.
 * 120 requests per minute.
 */
export const generalApiRateLimiter = rateLimit({
  max: 120,
  windowMs: 60 * 1000, // 1 minute
  message: "Too many requests, please try again later.",
  skip: (req) => {
    // Skip health check and the BetterAuth auth splat routes
    const url = req.originalUrl || "";
    return (
      url === "/" ||
      url.startsWith("/api/auth/") ||
      url.startsWith("/api/payments/initiate") ||
      url.startsWith("/api/payments/success") ||
      url.startsWith("/api/payments/fail") ||
      url.startsWith("/api/payments/cancel") ||
      url.startsWith("/api/payments/stripe/webhook") ||
      url.startsWith("/api/payments/ipn")
    );
  },
});

/**
 * Rate limit for public listing/search endpoints.
 * 60 requests per minute.
 */
export const publicSearchRateLimiter = rateLimit({
  max: 60,
  windowMs: 60 * 1000, // 1 minute
  message: "Too many listing requests, please try again later.",
  skip: (req) => {
    // Skip health check
    const url = req.originalUrl || "";
    return url === "/";
  },
});