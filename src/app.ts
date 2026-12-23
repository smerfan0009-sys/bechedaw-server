import express from "express";
import { toNodeHandler } from "better-auth/node";
import { getAuth } from "./lib/auth.js";
import { corsMiddleware } from "./config/cors.js";
import routes from "./routes/index.js";
import { generalApiRateLimiter } from "./middleware/rate-limit.js";
import { notFoundHandler, errorHandler } from "./middleware/error-handler.js";

const app = express();

// 1. CORS
app.use(corsMiddleware);

// 2. Better Auth — before body parsers
app.all("/api/auth/*splat", async (req, res, next) => {
  try {
    const auth = await getAuth();
    const handler = toNodeHandler(auth);
    return handler(req, res);
  } catch (error) {
    next(error);
  }
});

// 3. Body parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 4. Rate limiting — general baseline: 120 requests per minute for all /api/* routes
// Specific endpoint rate limiters are applied in individual route files
// (payment.routes.ts, ai.routes.ts, listing.routes.ts) and will stack with this
// general limiter. Since the specific limiters are stricter, they serve as the
// effective limit for those endpoints (e.g., 10/15min for payment init, 20/min for AI).
// SSLCommerz callbacks (success/fail/cancel/ipn) are NOT rate-limited so gateway
// notifications always get through; they are defined in payment.routes.ts and mounted
// via app.use("/api", routes) without an intervening rate limiter.
app.use("/api", generalApiRateLimiter);

// 5. Health check
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Bechedaw Server is running",
  });
});

// 6. API route diagnostics
app.use("/api", (req, _res, next) => {
  console.log(`[API REQUEST] ${req.method} ${req.originalUrl}`);
  next();
});

// 7. API routes
app.use("/api", routes);

// 8. 404 handler
app.use(notFoundHandler);

// 9. Global error handler
app.use(errorHandler);

export default app;
