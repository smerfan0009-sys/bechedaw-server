# Bechedaw.com - Security

## Purpose

Documents all security measures: RBAC, ownership checks, validation, rate limiting, CORS, Helmet, sensitive document protection, payment security, and environment security.

---

## 1. Authentication & Authorization Security

### RBAC Implementation

```typescript
// Middleware chain for every protected route:
// requireAuth → requireRole/requireApprovedSeller → requireOwnership (if needed)

app.get("/api/users/me", requireAuth, userController.getMe);
app.post("/api/listings", requireAuth, requireApprovedSeller, listingController.create);
app.patch("/api/listings/:id", requireAuth, requireOwnership(req => listing.sellerId), listingController.update);
app.get("/api/admin/users", requireAuth, requireRole("admin"), userController.listAll);
```

### Permission Matrix Enforcement

| Layer | Check | Failure Response |
|-------|-------|------------------|
| Route | `requireAuth` | 401 Unauthorized |
| Route | `requireRole("admin")` | 403 Forbidden |
| Route | `requireApprovedSeller` | 403 Forbidden + sellerStatus |
| Service | Ownership check | 403 Forbidden |
| Service | Business rule (e.g., seller can't buy own listing) | 409 Conflict |

### Token Security

```typescript
// JWT Verification (src/middleware/require-auth.ts)
const { payload } = await jwtVerify(token, JWKS, {
  issuer: "bechedaw-server",      // Must match BetterAuth config
  audience: "bechedaw-client",    // Must match BetterAuth config
  // clockTolerance: 30,         // Allow 30s clock skew
});

// ALWAYS re-read user from DB on EVERY protected request
const user = await db.collection("users").findOne({ _id: payload.sub });
// This ensures:
// - Ban status applies immediately
// - Role changes apply immediately
// - Seller status changes apply immediately
```

### Session Security

| Setting | Value | Purpose |
|---------|-------|---------|
| Cookie Name | `better-auth.session_token` | BetterAuth default |
| HttpOnly | `true` | Prevent XSS access |
| Secure | `true` (prod) | HTTPS only |
| SameSite | `lax` | CSRF protection |
| Path | `/` | All routes |
| Max Age | 7 days | Session lifetime |
| JWT Expiry | 7 days | Access token lifetime |

---

## 2. Input Validation

### Zod Validation Middleware

```typescript
// src/middleware/validate.ts
import { ZodSchema } from "zod";
import { Request, Response, NextFunction } from "express";
import { BadRequestError } from "../lib/http-error";

export function validate(schema: ZodSchema, source: "body" | "query" | "params" = "body") {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const errors = result.error.errors.map(e => ({
        field: e.path.join("."),
        message: e.message,
      }));
      throw new BadRequestError("Validation failed", { errors });
    }
    req[source] = result.data; // Replace with validated data
    next();
  };
}
```

### Validation Schemas Examples

```typescript
// src/modules/listing/listing.validation.ts
import { z } from "zod";

export const createListingSchema = z.object({
  body: z.object({
    title: z.string().min(3).max(100),
    description: z.string().min(10).max(5000),
    categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid category ID"),
    condition: z.enum(["new", "like-new", "used", "refurbished"]),
    price: z.number().int().positive().max(10000000), // Max 100,000 BDT
    location: z.string().min(2).max(100),
    images: z.array(z.string().url()).min(1).max(10),
  }),
});

export const updateListingSchema = z.object({
  params: z.object({ id: z.string().regex(/^[0-9a-fA-F]{24}$/) }),
  body: z.object({
    title: z.string().min(3).max(100).optional(),
    description: z.string().min(10).max(5000).optional(),
    categoryId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
    condition: z.enum(["new", "like-new", "used", "refurbished"]).optional(),
    price: z.number().int().positive().max(10000000).optional(),
    location: z.string().min(2).max(100).optional(),
    images: z.array(z.string().url()).min(1).max(10).optional(),
  }),
});
```

### Price Manipulation Prevention

```typescript
// NEVER trust frontend price
// ALWAYS fetch from database

// In order.service.createOrder():
const listing = await db.collection("listings").findOne({ _id: listingId });
const amount = listing.price; // Authoritative price from DB

// In payment.service.init():
const order = await db.collection("orders").findOne({ _id: orderId });
const amount = order.amount; // From order snapshot, not request
```

---

## 3. Rate Limiting

### Rate Limit Tiers

| Endpoint Category | Limit | Window | Key |
|-------------------|-------|--------|-----|
| Auth (login, register) | 10 | 15 min | IP |
| Password reset | 3 | 1 hour | IP |
| Payment init | 30 | 1 hour | User |
| SSLCommerz callbacks | 100 | 1 min | IP |
| AI Assistant | 20 | 1 min | User |
| Image upload | 50 | 1 hour | User |
| Document upload | 10 | 1 hour | User |
| General API | 100 | 1 min | User |
| Admin actions | 200 | 1 min | User |

### Implementation

```typescript
// src/middleware/rate-limit.ts
import rateLimit from "express-rate-limit";

export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => req.ip,
  message: { success: false, error: "Too many attempts, try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});

export const paymentRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => req.user?._id || req.ip,
  message: { success: false, error: "Payment rate limit exceeded" },
});

export const aiRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: (req) => req.user?._id || req.ip,
  message: { success: false, error: "AI rate limit exceeded" },
});
```

---

## 4. CORS Configuration

```typescript
// src/config/cors.ts
import { env } from "./env";

export const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    const allowedOrigins = [
      env.BETTER_AUTH_CLIENT_URL, // e.g., http://localhost:3000
      env.CORS_ORIGIN,            // Additional allowed origins
    ].filter(Boolean);
    
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true, // Allow cookies
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
  exposedHeaders: ["X-Request-ID"],
  maxAge: 86400, // 24 hours
};
```

---

## 5. Helmet Security Headers

```typescript
// In src/app.ts
import helmet from "helmet";

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"], // Next.js needs unsafe-inline for dev
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      connectSrc: ["'self'", env.BETTER_AUTH_URL, "https://api.imgbb.com"],
      frameSrc: ["'self'", "https://sandbox.sslcommerz.com", "https://securepay.sslcommerz.com"],
    },
  },
  crossOriginEmbedderPolicy: false, // Needed for SSLCommerz iframe
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
}));
```

---

## 6. Sensitive Document Protection

### NID/Document Security

| Threat | Mitigation |
|--------|------------|
| Public exposure | Private storage (S3/local), NOT ImgBB |
| Unauthorized access | Admin-only signed URLs, 5-min expiry |
| Data at rest | S3 SSE-AES256 or encrypted disk |
| Data in transit | HTTPS only, signed URLs over HTTPS |
| Audit trail | Log every access with user, timestamp, action |
| Accidental deletion | Soft delete, backup retention |

### Access Control

```typescript
// GET /api/uploads/document/:key
// Middleware: requireAuth → requireRole("admin")

async function getDocument(req: AuthenticatedRequest, res: Response) {
  const { key } = req.params;
  
  // Verify key belongs to a valid document
  const doc = await db.collection("users").findOne({ nidDocumentKey: key });
  const app = await db.collection("sellerApplications").findOne({ nidDocumentKey: key });
  
  if (!doc && !app) {
    throw new NotFoundError("Document not found");
  }
  
  // Generate signed URL
  const url = await storage.generateSignedUrl(key, 300); // 5 min
  
  // Log access
  await db.collection("auditLogs").insertOne({
    action: "document_access",
    userId: req.user._id,
    targetKey: key,
    ip: req.ip,
    timestamp: new Date(),
  });
  
  if (url.startsWith("http")) {
    return res.redirect(url);
  }
  // Local proxy...
}
```

---

## 7. Payment Security

### SSLCommerz Security

```typescript
// Validation Requirements:
1. ALWAYS validate with SSLCommerz validation API (never trust callback alone)
2. Verify: amount, currency, tran_id, val_id, status
3. Check risk_level: high = flag for manual review
4. Idempotent processing: check payment.status before updating
5. Never hold MongoDB transaction during external API call
6. Use partial unique index: payments.orderId unique where status="paid"

// Callback verification:
const validation = await sslcommerzClient.validate(val_id);
if (validation.status !== "VALID") throw new BadRequestError("Invalid payment");
if (validation.amount !== expectedAmount) throw new BadRequestError("Amount mismatch");
if (validation.tran_id !== ourTransactionId) throw new BadRequestError("Transaction ID mismatch");
```

### Payment Flow Security

| Step | Security Measure |
|------|------------------|
| Order creation | Atomic reservation + transaction |
| Payment init | Amount from order snapshot, not request |
| Redirect | HTTPS URLs, validated domains |
| Callback | Server-side validation, idempotent |
| IPN | Server-to-server, same validation |
| Success | Atomic: payment+order+listing update |
| Failure | Release reservation, notify |
| Refund | Admin only, gateway refund if needed |

---

## 8. Environment Security

### Environment Variable Rules

```typescript
// src/config/env.ts
import { z } from "zod";

const envSchema = z.object({
  // App
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(4000),
  API_URL: z.string().url(),
  
  // MongoDB (REQUIRED: Replica Set URI)
  MONGODB_URI: z.string().min(1, "MongoDB URI required"),
  MONGODB_DB: z.string().default("bechedaw"),
  
  // BetterAuth
  BETTER_AUTH_SECRET: z.string().min(32, "Secret must be 32+ chars"),
  BETTER_AUTH_URL: z.string().url(),
  BETTER_AUTH_CLIENT_URL: z.string().url(),
  
  // Google OAuth (optional)
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  
  // SSLCommerz
  SSLCOMMERZ_STORE_ID: z.string().min(1),
  SSLCOMMERZ_STORE_PASSWORD: z.string().min(1),
  SSLCOMMERZ_IS_SANDBOX: z.coerce.boolean().default(true),
  SSLCOMMERZ_SUCCESS_URL: z.string().url(),
  SSLCOMMERZ_FAIL_URL: z.string().url(),
  SSLCOMMERZ_CANCEL_URL: z.string().url(),
  SSLCOMMERZ_IPN_URL: z.string().url(),
  
  // Gemini
  GEMINI_API_KEY: z.string().min(1),
  
  // ImgBB
  IMGBB_API_KEY: z.string().min(1),
  
  // Storage
  STORAGE_TYPE: z.enum(["s3", "local"]).default("local"),
  AWS_REGION: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_S3_BUCKET: z.string().optional(),
  AWS_S3_PRIVATE_PREFIX: z.string().default("documents/"),
  LOCAL_STORAGE_PATH: z.string().default("./private-uploads"),
  
  // CORS
  CORS_ORIGIN: z.string().url().optional(),
  
  // Rate Limits
  RATE_LIMIT_AUTH: z.string().default("10/15m"),
  RATE_LIMIT_PAYMENT: z.string().default("30/1h"),
  RATE_LIMIT_AI: z.string().default("20/1m"),
  RATE_LIMIT_UPLOAD: z.string().default("50/1h"),
});

export const env = envSchema.parse(process.env);
```

### Secrets Management

| Secret | Storage | Rotation |
|--------|---------|----------|
| `BETTER_AUTH_SECRET` | Env var (32+ chars) | Quarterly |
| `SSLCOMMERZ_STORE_PASSWORD` | Env var | Per SSLCommerz policy |
| `GEMINI_API_KEY` | Env var | Per Google policy |
| `IMGBB_API_KEY` | Env var | Per ImgBB policy |
| `AWS_SECRET_ACCESS_KEY` | Env var / Secrets Manager | Quarterly |
| `MONGODB_URI` (with password) | Env var / Secrets Manager | Quarterly |

### Production Checklist

- [ ] All secrets in secure secret manager (not .env files)
- [ ] `NODE_ENV=production`
- [ ] `BETTER_AUTH_SECRET` generated with `openssl rand -base64 32`
- [ ] MongoDB Replica Set with auth enabled
- [ ] SSLCommerz live credentials (not sandbox)
- [ ] HTTPS enforced (valid TLS certificates)
- [ ] CORS restricted to production domain only
- [ ] Rate limits strict
- [ ] Helmet CSP configured for production
- [ ] Audit logging enabled
- [ ] Error tracking (Sentry) configured

---

## 9. File Upload Security

### Validation

```typescript
// upload.validation.ts
export const uploadImageSchema = z.object({
  file: z.instanceof(File).refine(f => f.size <= 5 * 1024 * 1024, "Max 5MB")
    .refine(f => ["image/jpeg", "image/png", "image/webp"].includes(f.type), "Invalid type"),
});

export const uploadDocumentSchema = z.object({
  file: z.instanceof(File).refine(f => f.size <= 10 * 1024 * 1024, "Max 10MB")
    .refine(f => ["application/pdf", "image/jpeg", "image/png"].includes(f.type), "Invalid type"),
});
```

### Sanitization

- Strip EXIF data from images
- Validate MIME type matches file signature
- Generate safe filenames (no user input in path)
- Virus scan (planned for production)

---

## 10. Audit Logging

```typescript
// For sensitive actions
async function auditLog(action: string, userId: string, details: Record<string, unknown>) {
  await db.collection("auditLogs").insertOne({
    action,
    userId,
    details,
    ip: details.ip,
    userAgent: details.userAgent,
    timestamp: new Date(),
  });
}

// Actions to log:
// - Admin: ban/unban, promote, suspend, approve/reject listings/applications
// - Payment: refund, manual intervention
// - Document: access, upload, delete
// - Auth: login, logout, password change
```

---

## Related Documents

- [Authentication & RBAC](05-authentication-rbac.md)
- [Domain Workflows](06-domain-workflows.md)
- [Integrations](07-integrations.md)
- [Database Design](04-database.md)