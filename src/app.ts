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

// 3. Body parsers — capture rawBody via verify without consuming the stream
//    for Stripe webhook signature verification.
app.use(
  express.json({
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);
app.use(express.urlencoded({ extended: true }));

// 4. Rate limiting — general baseline: 120 requests per minute for all /api/* routes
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
