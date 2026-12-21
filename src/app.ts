import express from "express";
import { toNodeHandler } from "better-auth/node";
import { getAuth } from "./lib/auth.js";
import { corsMiddleware } from "./config/cors.js";
import routes from "./routes/index.js";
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

// 4. Health check
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Bechedaw Server is running",
  });
});

// 5. API route diagnostics
app.use("/api", (req, _res, next) => {
  console.log(`[API REQUEST] ${req.method} ${req.originalUrl}`);
  next();
});

// 6. API routes
app.use("/api", routes);

// 7. 404 handler
app.use(notFoundHandler);

// 8. Global error handler
app.use(errorHandler);

export default app;
