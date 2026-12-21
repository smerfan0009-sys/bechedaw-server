import express from "express";
import { toNodeHandler } from "better-auth/node";
import { getAuth } from "./lib/auth.js";
import { corsMiddleware } from "./config/cors.js";
import routes from "./routes/index.js";
import { notFoundHandler, errorHandler } from "./middleware/error-handler.js";

const app = express();

// 1. CORS Middleware
app.use(corsMiddleware);

// 2. BetterAuth Routes (express.json() の前に 있어야します)
app.all("/api/auth/*splat", async (req, res, next) => {
  try {
    const auth = await getAuth();
    const handler = toNodeHandler(auth);
    return handler(req, res);
  } catch (err) {
    return next(err);
  }
});

// 3. Body Parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 4. Check
app.get("/", (_req, res) => {
  res.json({ success: true, message: "Bechedaw Server is running" });
});

// 5. API Routes
app.use("/api", routes);

// 6. 404 Not Found handler — must be after all routes
app.use(notFoundHandler);

// 7. Global error-handler — must be mounted last
app.use(errorHandler);

export default app;