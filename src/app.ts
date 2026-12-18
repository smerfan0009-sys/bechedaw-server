import express from "express";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth";
import { corsMiddleware } from "./config/cors";

const app = express();

// 1. CORS Middleware
app.use(corsMiddleware);

// 2. BetterAuth Routes (express.json() before this middleware is not required, as BetterAuth handles JSON parsing internally)
app.all("/api/auth/*splat", toNodeHandler(auth));

// 3. Body Parsers
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 4. Health Check
app.get("/health", (_req, res) => {
  res.json({ success: true, message: "Bechedaw Server is running" });
});

// Future: Add your API routes here
// app.use("/api", routes);

export default app;
