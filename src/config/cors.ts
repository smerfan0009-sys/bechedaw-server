import cors from "cors";

const normalizeOrigin = (value: string) => value.trim().replace(/\/+$/, "");

const rawOrigins = [
  process.env.CLIENT_URL || "http://localhost:3000",
  ...(process.env.NODE_ENV !== "production"
    ? ["http://localhost:3000", "http://127.0.0.1:3000"]
    : []),
];

const allowedOrigins = new Set(rawOrigins.map(normalizeOrigin).filter(Boolean));

// Payment callbacks may post back with Origin: "null" for cross-origin requests.
const paymentGatewayOrigins = new Set(["null"]);

export const corsMiddleware = cors({
  origin: (origin, callback) => {
    if (!origin) {
      callback(null, true);
      return;
    }

    const normalized = normalizeOrigin(origin);
    if (
      allowedOrigins.has(normalized) ||
      paymentGatewayOrigins.has(normalized)
    ) {
      callback(null, true);
    } else {
      callback(new Error(`Not allowed by CORS: ${origin}`));
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
  exposedHeaders: ["Set-Cookie"],
  maxAge: 86400,
});
