# Bechedaw.com - Deployment Guide

## Purpose

Documents deployment procedures for both client and server, MongoDB Replica Set requirements, environment variables, CORS, production payment callbacks, route refresh verification, and health checks.

---

## Architecture Overview

```
Production:
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐                │
│  │   CDN/Edge   │     │  Load        │     │  App Servers │                │
│  │  (Vercel/    │────▶│  Balancer    │────▶│  (Express)   │                │
│  │   Cloudflare)│     │              │     │  x N replicas│                │
│  └──────────────┘     └──────────────┘     └──────┬───────┘                │
│                                                    │                        │
│                              ┌─────────────────────┼───────────┐            │
│                              ▼                     ▼           ▼            │
│                       ┌──────────────┐      ┌──────────────┐  ┌────────┐   │
│                       │  MongoDB     │      │  External    │  │ Object │   │
│                       │  Atlas/RS    │      │  APIs        │  │ Storage│   │
│                       │  (Primary +  │      │  (SSLCommerz,│  │ (S3)   │   │
│                       │   Secondaries)│     │   Gemini,    │  │        │   │
│                       └──────────────┘      │   ImgBB)     │  └────────┘   │
│                                            └──────────────┘               │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## MongoDB Replica Set Requirement

### Why Replica Set?

**MongoDB transactions require a Replica Set**. Without it:
- Order creation + reservation fails
- Payment confirmation + listing update fails
- Any multi-document atomic operation fails

### Development Setup (Docker Compose)

```yaml
# docker-compose.yml
version: '3.8'

services:
  mongo1:
    image: mongo:7
    command: mongod --replSet rs0 --port 27017 --bind_ip_all
    ports:
      - "27017:27017"
    volumes:
      - mongo1-data:/data/db
    healthcheck:
      test: echo 'db.runCommand("ping").ok' | mongosh localhost:27017/test --quiet
      interval: 10s
      timeout: 5s
      retries: 5

  mongo2:
    image: mongo:7
    command: mongod --replSet rs0 --port 27018 --bind_ip_all
    ports:
      - "27018:27018"
    volumes:
      - mongo2-data:/data/db

  mongo3:
    image: mongo:7
    command: mongod --replSet rs0 --port 27019 --bind_ip_all
    ports:
      - "27019:27019"
    volumes:
      - mongo3-data:/data/db

  mongo-init:
    image: mongo:7
    depends_on:
      mongo1:
        condition: service_healthy
    entrypoint: >
      mongosh --host mongo1:27017 --eval '
        rs.initiate({
          _id: "rs0",
          members: [
            { _id: 0, host: "mongo1:27017" },
            { _id: 1, host: "mongo2:27018" },
            { _id: 2, host: "mongo3:27019" }
          ]
        })
      '

volumes:
  mongo1-data:
  mongo2-data:
  mongo3-data:
```

**Connection String for Dev:**
```bash
MONGODB_URI=mongodb://localhost:27017,localhost:27018,localhost:27019/bechedaw?replicaSet=rs0
```

### Production Setup (MongoDB Atlas)

1. Create Atlas cluster (M10+ for production)
2. Enable Database Access (username/password)
3. Configure Network Access (allow app server IPs)
4. Get connection string:
```bash
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/bechedaw?replicaSet=atlas-xxxx&retryWrites=true&w=majority
```

### Self-Hosted Production

- 3+ node replica set
- Authentication enabled
- TLS/SSL configured
- Backup strategy (point-in-time recovery)
- Monitoring (Atlas, Prometheus, or custom)

---

## Server Deployment

### Environment Variables (Production)

```bash
# App
NODE_ENV=production
PORT=4000
API_URL=https://api.bechedaw.com

# MongoDB (Atlas Replica Set)
MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/bechedaw?replicaSet=atlas-xxxx&retryWrites=true&w=majority
MONGODB_DB=bechedaw

# BetterAuth
BETTER_AUTH_SECRET=<32+ char secret from openssl rand -base64 32>
BETTER_AUTH_URL=https://api.bechedaw.com
BETTER_AUTH_CLIENT_URL=https://bechedaw.com

# Google OAuth (optional)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

# SSLCommerz (LIVE credentials)
SSLCOMMERZ_STORE_ID=<live_store_id>
SSLCOMMERZ_STORE_PASSWORD=<live_store_password>
SSLCOMMERZ_IS_SANDBOX=false
SSLCOMMERZ_SUCCESS_URL=https://bechedaw.com/payment/success
SSLCOMMERZ_FAIL_URL=https://bechedaw.com/payment/fail
SSLCOMMERZ_CANCEL_URL=https://bechedaw.com/payment/cancel
SSLCOMMERZ_IPN_URL=https://api.bechedaw.com/api/payments/ipn

# Gemini
GEMINI_API_KEY=<production_key>

# ImgBB
IMGBB_API_KEY=<production_key>

# Storage (S3 for production)
STORAGE_TYPE=s3
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=<access_key>
AWS_SECRET_ACCESS_KEY=<secret_key>
AWS_S3_BUCKET=bechedaw-documents
AWS_S3_PRIVATE_PREFIX=documents/

# CORS
CORS_ORIGIN=https://bechedaw.com

# Rate Limits (stricter for production)
RATE_LIMIT_AUTH=10/15m
RATE_LIMIT_PAYMENT=30/1h
RATE_LIMIT_AI=20/1m
RATE_LIMIT_UPLOAD=50/1h
```

### Build & Run

```bash
# Install dependencies
npm ci --production=false

# Build TypeScript
npm run build

# Run database migrations/indexes
npm run db:indexes
npm run db:seed:admin
npm run db:seed:categories

# Start production server
npm run start
```

### Process Management (PM2)

```bash
# ecosystem.config.js
module.exports = {
  apps: [{
    name: 'bechedaw-server',
    script: 'dist/server.js',
    instances: 'max', // Or specific number
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 4000,
    },
    error_file: '/var/log/bechedaw/error.log',
    out_file: '/var/log/bechedaw/out.log',
    log_file: '/var/log/bechedaw/combined.log',
    time: true,
    max_memory_restart: '1G',
    restart_delay: 5000,
  }]
};

# Start
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

### Docker Deployment (Alternative)

```dockerfile
# Dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --production=false

COPY . .
RUN npm run build

# Remove dev dependencies
RUN npm prune --production

EXPOSE 4000

CMD ["node", "dist/server.js"]
```

```yaml
# docker-compose.prod.yml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "4000:4000"
    environment:
      - NODE_ENV=production
    env_file:
      - .env.production
    depends_on:
      - mongo
    restart: unless-stopped
  
  mongo:
    image: mongo:7
    # ... replica set config
```

---

## Client Deployment (Vercel)

### Environment Variables (Production)

```bash
# Next.js
NEXT_PUBLIC_APP_URL=https://bechedaw.com
NEXT_PUBLIC_SERVER_URL=https://api.bechedaw.com
NEXT_PUBLIC_API_URL=https://api.bechedaw.com/api

# BetterAuth Client
NEXT_PUBLIC_BETTER_AUTH_URL=https://api.bechedaw.com
```

### Vercel Configuration

```json
// vercel.json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://api.bechedaw.com/api/:path*"
    }
  ],
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "X-Frame-Options", "value": "DENY" },
        { "key": "X-XSS-Protection", "value": "1; mode=block" }
      ]
    }
  ]
}
```

### Next.js Config for Production

```typescript
// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  
  // Image optimization
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "ibb.co" },      // ImgBB
      { protocol: "https", hostname: "*.imgbb.com" }, // ImgBB CDN
      { protocol: "https", hostname: "lh3.googleusercontent.com" }, // Google OAuth avatars
    ],
    formats: ["image/avif", "image/webp"],
  },
  
  // Rewrites handled by vercel.json in production
  // Kept for local development
  async rewrites() {
    if (process.env.NODE_ENV === "development") {
      return [
        {
          source: "/api/:path*",
          destination: `${process.env.NEXT_PUBLIC_SERVER_URL}/api/:path*`,
        },
      ];
    }
    return [];
  },
  
  // Experimental features
  experimental: {
    optimizePackageImports: ["lucide-react", "@radix-ui/react-icons"],
  },
  
  // Security headers (supplement vercel.json)
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-DNS-Prefetch-Control", "value": "on" },
          { key: "X-Download-Options", "value": "noopen" },
          { key: "X-Permitted-Cross-Domain-Policies", "value": "none" },
        ],
      },
    ];
  },
};

export default nextConfig;
```

### Build & Deploy

```bash
# Install
npm ci

# Build
npm run build

# Deploy to Vercel
vercel --prod
```

### Vercel Project Settings

- **Framework Preset**: Next.js
- **Root Directory**: `bechedaw-client`
- **Build Command**: `npm run build`
- **Output Directory**: `.next`
- **Install Command**: `npm ci`
- **Environment Variables**: Add all production vars above

---

## CORS Configuration

### Server CORS (Production)

```typescript
// src/config/cors.ts
const allowedOrigins = [
  "https://bechedaw.com",
  "https://www.bechedaw.com",
];

export const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error("CORS not allowed"));
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Request-ID"],
  exposedHeaders: ["X-Request-ID"],
  maxAge: 86400,
};
```

### Client CORS (Vercel)

Vercel handles CORS automatically for rewrites. The rewrite to `/api/*` preserves cookies and headers.

---

## SSLCommerz Production Callbacks

### Callback URLs Must Be Publicly Accessible

| Callback | URL | Requirements |
|----------|-----|--------------|
| Success | `https://bechedaw.com/payment/success` | HTTPS, public |
| Fail | `https://bechedaw.com/payment/fail` | HTTPS, public |
| Cancel | `https://bechedaw.com/payment/cancel` | HTTPS, public |
| IPN | `https://api.bechedaw.com/api/payments/ipn` | HTTPS, public, POST allowed |

### SSLCommerz Merchant Panel Configuration

1. Login to SSLCommerz merchant panel
2. Go to **Settings → API Configuration**
3. Set:
   - **Success URL**: `https://bechedaw.com/payment/success`
   - **Fail URL**: `https://bechedaw.com/payment/fail`
   - **Cancel URL**: `https://bechedaw.com/payment/cancel`
   - **IPN URL**: `https://api.bechedaw.com/api/payments/ipn`
4. Enable **IPN** (Instant Payment Notification)
5. Save and test with sandbox first, then live

### IPN Requirements

- Must respond **200 OK** within 10 seconds
- SSLCommerz retries on non-200
- Handler must be idempotent
- No authentication on IPN endpoint (SSLCommerz doesn't send auth)

---

## Route Refresh Verification

### Critical Requirement

> "Logged-in users must not be redirected to the login page when refreshing a private route."

### Implementation Checklist

#### Server-Side (Next.js Layouts)

```typescript
// bechedaw-client/src/app/dashboard/layout.tsx
import { getServerSession } from "@/lib/session";
import { redirect } from "next/navigation";

export default async function DashboardLayout({ children }) {
  // This runs on EVERY request (including refresh)
  const session = await getServerSession();
  
  if (!session?.user) {
    redirect("/login");
  }
  
  // Check role and redirect to appropriate dashboard
  const { role, sellerStatus } = session.user;
  
  if (role === "admin") {
    // Allow admin dashboard
  } else if (role === "seller") {
    if (sellerStatus !== "approved") {
      redirect("/dashboard/user"); // Pending/rejected sellers go to user dashboard
    }
  } else {
    // Allow user dashboard
  }
  
  return <DashboardShell>{children}</DashboardShell>;
}
```

#### Client-Side Guards (UX Only)

```typescript
// bechedaw-client/src/hooks/useAuth.ts
export function useAuth() {
  const { data: session } = useSession(); // BetterAuth client hook
  
  const isAuthenticated = !!session?.user;
  const userRole = session?.user?.role;
  const sellerStatus = session?.user?.sellerStatus;
  
  // For conditional rendering only - NOT for security
  const canAccessSellerDashboard = userRole === "seller" && sellerStatus === "approved";
  
  return { session, isAuthenticated, userRole, sellerStatus, canAccessSellerDashboard };
}
```

### Verification Steps

1. Login as buyer → Navigate to `/dashboard/user/orders` → Refresh (F5) → Should stay on page
2. Login as approved seller → Navigate to `/dashboard/seller/listings` → Refresh → Should stay
3. Login as admin → Navigate to `/dashboard/admin/users` → Refresh → Should stay
4. Logout → Try accessing `/dashboard/user` → Should redirect to login
5. Expired session → Any dashboard → Refresh → Redirects to login

---

## Health Checks

### Server Health Endpoint

```typescript
// GET /health
app.get("/health", async (req, res) => {
  const checks = await Promise.allSettled([
    checkMongoDB(),
    checkSSLCommerz(),
    checkGemini(),
    checkImgBB(),
    checkStorage(),
  ]);
  
  const results = {
    mongodb: checks[0].status === "fulfilled" ? "ok" : "failed",
    sslcommerz: checks[1].status === "fulfilled" ? "ok" : "failed",
    gemini: checks[2].status === "fulfilled" ? "ok" : "failed",
    imgbb: checks[3].status === "fulfilled" ? "ok" : "failed",
    storage: checks[4].status === "fulfilled" ? "ok" : "failed",
  };
  
  const healthy = Object.values(results).every(r => r === "ok");
  
  res.status(healthy ? 200 : 503).json({
    status: healthy ? "healthy" : "degraded",
    checks: results,
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

async function checkMongoDB() {
  await db.command({ ping: 1 });
}
```

### Load Balancer Health Check

Configure load balancer (AWS ALB, nginx, etc.) to:
- **Path**: `/health`
- **Interval**: 30 seconds
- **Timeout**: 5 seconds
- **Healthy Threshold**: 2
- **Unhealthy Threshold**: 3

---

## SSL/TLS Configuration

### Production Requirements

| Component | Requirement |
|-----------|-------------|
| Client (Vercel) | Automatic (Vercel provides) |
| Server (API) | Valid certificate (Let's Encrypt or paid) |
| MongoDB Atlas | Automatic (Atlas provides) |
| SSLCommerz | Uses their certificates |
| External APIs | HTTPS only |

### Server TLS (If Self-Hosted)

```bash
# Using nginx as reverse proxy with Let's Encrypt
# /etc/nginx/sites-available/api.bechedaw.com

server {
    listen 443 ssl http2;
    server_name api.bechedaw.com;
    
    ssl_certificate /etc/letsencrypt/live/api.bechedaw.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/api.bechedaw.com/privkey.pem;
    
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    
    location / {
        proxy_pass http://localhost:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

---

## Monitoring & Logging

### Structured Logging (Production)

```typescript
// src/lib/logger.ts
import pino from "pino";

export const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  formatters: {
    level: (label) => ({ level: label }),
  },
  timestamp: pino.stdTimeFunctions.isoTime,
  base: {
    service: "bechedaw-server",
    version: process.env.APP_VERSION,
  },
});

// Usage
logger.info({ userId, action: "order_created" }, "Order created");
logger.error({ err, userId, action: "payment_failed" }, "Payment failed");
```

### Error Tracking (Sentry)

```typescript
// src/app.ts
import * as Sentry from "@sentry/node";

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: process.env.NODE_ENV,
  tracesSampleRate: 0.1,
});

app.use(Sentry.Handlers.requestHandler());
app.use(Sentry.Handlers.tracingHandler());
// ... routes
app.use(Sentry.Handlers.errorHandler());
```

---

## Deployment Checklist

### Pre-Deployment

- [ ] All environment variables set in production
- [ ] MongoDB Replica Set running and accessible
- [ ] SSLCommerz live credentials configured
- [ ] SSLCommerz callback URLs configured in merchant panel
- [ ] Google Gemini API key valid
- [ ] ImgBB API key valid
- [ ] S3 bucket created with proper policies
- [ ] DNS records pointing to correct endpoints
- [ ] TLS certificates valid
- [ ] Database indexes created
- [ ] Admin user seeded
- [ ] Categories seeded

### Post-Deployment Verification

- [ ] `GET https://api.bechedaw.com/health` returns healthy
- [ ] Client loads at `https://bechedaw.com`
- [ ] Registration (Buy) works
- [ ] Registration (Sell) creates pending seller
- [ ] Login/Logout works
- [ ] Route refresh works for all dashboards
- [ ] Browse listings works
- [ ] Search/filter/pagination works
- [ ] Checkout flow works (sandbox first)
- [ ] SSLCommerz callbacks work
- [ ] Payment verification works
- [ ] Order confirmation works
- [ ] Seller dashboard accessible (approved only)
- [ ] Admin dashboard accessible
- [ ] AI Assistant works
- [ ] Notifications appear
- [ ] Image upload works (ImgBB)
- [ ] Document upload works (S3)
- [ ] CORS headers correct
- [ ] Rate limiting works
- [ ] Error pages display correctly

### Rollback Plan

```bash
# Server rollback
pm2 stop bechedaw-server
# Deploy previous version
pm2 start ecosystem.config.js

# Client rollback (Vercel)
vercel rollback [deployment-url]

# Database rollback (if needed)
# Restore from Atlas point-in-time backup
```

---

## Related Documents

- [Architecture](02-architecture.md)
- [Security](08-security.md)
- [Testing](09-testing.md)
- [Implementation Roadmap](11-implementation-roadmap.md)