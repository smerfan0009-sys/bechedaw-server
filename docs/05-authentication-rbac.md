# Bechedaw.com - Authentication & RBAC

## Purpose

Defines the complete authentication and authorization strategy using BetterAuth with MongoDB adapter and JWT plugin, including token transport, JWKS verification, session lifecycle, registration flows, role permissions, seller approval, and account ban behavior.

---

## BetterAuth Configuration

### Core Setup

```typescript
// src/lib/auth.ts
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { jwt } from "better-auth/plugins";
import { db } from "../config/db";

export const auth = betterAuth({
  database: mongodbAdapter(db),
  
  // Map BetterAuth's user model to our 'users' collection
  user: {
    modelName: "users",
    fields: {
      image: "profileImage",  // Map BetterAuth's image field to our profileImage
    },
    additionalFields: {
      // Server-controlled fields - NEVER accept from public registration
      role: { 
        type: "string", 
        default: "user",
        input: false  // Critical: prevent client from setting role
      },
      sellerStatus: { 
        type: "string", 
        default: null,
        input: false
      },
      businessName: { 
        type: "string", 
        default: null,
        input: false  // Set via seller application only
      },
      businessDescription: { 
        type: "string", 
        default: null,
        input: false
      },
      nidDocumentKey: { 
        type: "string", 
        default: null,
        input: false
      },
      phone: { 
        type: "string", 
        default: null 
      },
      address: { 
        type: "string", 
        default: null 
      },
      isBanned: { 
        type: "boolean", 
        default: false,
        input: false
      },
      wishlist: { 
        type: "array", 
        default: [] 
      },
    },
  },
  
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
    requireEmailVerification: false, // Dev: false, Prod: true
    // Custom password validation
    passwordValidator: (password: string) => {
      const hasUpper = /[A-Z]/.test(password);
      const hasLower = /[a-z]/.test(password);
      const hasMinLength = password.length >= 6;
      if (!hasUpper || !hasLower || !hasMinLength) {
        throw new Error("Password must be at least 6 characters with uppercase and lowercase");
      }
    },
  },
  
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },
  
  plugins: [
    jwt({
      // JWT plugin configuration
      issuer: "bechedaw-server",
      audience: "bechedaw-client",
      expirationTime: "7d",  // Access token expiry
      // Refresh token handled by BetterAuth session cookie
    }),
  ],
  
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 60 * 60 * 24 * 7, // 7 days
    },
    // Session cookie settings
    cookie: {
      name: "better-auth.session_token",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    },
  },
  
  // Mount BetterAuth routes at /api/auth/*
  basePath: "/api/auth",
  
  // Trusted origins for CORS
  trustedOrigins: [process.env.BETTER_AUTH_CLIENT_URL!],
  
  // Advanced: custom hooks
  hooks: {
    after: [
      {
        matcher: (ctx) => ctx.path === "/sign-up/email",
        handler: async (ctx) => {
          // Auto-create seller application for "Sell" registrations
          if (ctx.body.role === "sell") {
            await createSellerApplicationForUser(ctx.user.id);
          }
        },
      },
    ],
  },
});
```

### JWT Plugin Details

The BetterAuth JWT plugin:
- Issues access tokens (JWT) alongside session cookies
- Creates `/api/auth/jwks` endpoint for public key discovery
- Tokens contain: `sub` (user ID), `iss` (issuer), `aud` (audience), `exp`, `iat`
- **Access token expiry**: 7 days (configurable)
- **Refresh**: Via session cookie (automatic by BetterAuth client)

---

## Client-Side Authentication (Next.js)

### BetterAuth Client Setup

```typescript
// bechedaw-client/src/lib/auth-client.ts
import { createAuthClient } from "better-auth/client";

export const authClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_SERVER_URL, // e.g., http://localhost:4000
  fetchOptions: {
    credentials: "include", // Send cookies with requests
  },
});

// Helper functions
export async function getSession() {
  const { data, error } = await authClient.getSession();
  return { session: data, error };
}

export async function signIn(email: string, password: string) {
  return authClient.signIn.email({ email, password });
}

export async function signUp(data: { name: string; email: string; password: string; role: "buy" | "sell" }) {
  return authClient.signUp.email({ 
    ...data, 
    // BetterAuth expects 'role' as custom field
    // We'll handle mapping in server hook
  });
}

export async function signOut() {
  return authClient.signOut();
}

export async function signInSocial(provider: "google") {
  return authClient.signIn.social({ provider });
}
```

### Server-Side Session Access (Next.js Layouts)

```typescript
// bechedaw-client/src/lib/session.ts
import { authClient } from "./auth-client";
import { cookies } from "next/headers";

// For Server Components (dashboard layouts)
export async function getServerSession() {
  const cookieStore = await cookies();
  // BetterAuth client can read session from cookies
  const { data } = await authClient.getSession({
    fetchOptions: {
      headers: {
        cookie: cookieStore.toString(),
      },
    },
  });
  return data;
}

// For API routes / Server Actions
export async function getUserFromSession() {
  const session = await getServerSession();
  if (!session?.user) return null;
  return session.user;
}
```

---

## JWT Token Transport to Express

### How It Works

1. **BetterAuth sets session cookie** (`better-auth.session_token`) on login
2. **Next.js client reads session** via `authClient.getSession()` 
2. **Client retrieves JWT access token** using `authClient.token()` method (BetterAuth JWT plugin)
3. **Client attaches JWT to API calls** as `Authorization: Bearer <token>`

### Client API Client

```typescript
// bechedaw-client/src/lib/api.ts
import { authClient } from "./auth-client";

const API_BASE = process.env.NEXT_PUBLIC_API_URL; // e.g., http://localhost:4000/api

async function getAuthHeaders(): Promise<Record<string, string>> {
  // Use authClient.token() to get the JWT access token from BetterAuth JWT plugin
  const token = await authClient.token();
  if (!token) {
    return { "Content-Type": "application/json" };
  }
  return { 
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = await getAuthHeaders();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...headers, ...options.headers },
    credentials: "include", // Also send cookie for BetterAuth session validation
  });
  
  if (!res.ok) {
    const error = await res.json().catch(() => ({ message: "Request failed" }));
    throw new Error(error.message || `HTTP ${res.status}`);
  }
  return res.json();
}
```

---

## Express JWT Verification Middleware

### JWKS Configuration

```typescript
// src/lib/jwks.ts
import { createRemoteJWKSet } from "jose";
import { env } from "../config/env";

// BetterAuth JWKS endpoint (mounted at basePath + /jwks, e.g., /api/auth/jwks)
const JWKS_URL = `${env.BETTER_AUTH_URL}/api/auth/jwks`;

export const JWKS = createRemoteJWKSet(new URL(JWKS_URL), {
  // Cache keys for 1 hour, refresh on rotation
  cacheMaxAge: 60 * 60 * 1000,
  // Rate limit JWKS requests
  rateLimit: true,
  cooldownDuration: 60 * 1000,
});
```

### Authentication Middleware

```typescript
// src/middleware/require-auth.ts
import { Request, Response, NextFunction } from "express";
import { jwtVerify, JWTPayload } from "jose";
import { JWKS } from "../lib/jwks";
import { env } from "../config/env";
import { User } from "../modules/user/user.model";
import { db } from "../config/db";

export interface AuthenticatedRequest extends Request {
  user: User;
  session: { userId: string; role: string };
}

export async function requireAuth(
  req: AuthenticatedRequest, 
  res: Response, 
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader?.startsWith("Bearer ")) {
    return res.status(401).json({ 
      success: false, 
      error: "Missing or invalid Authorization header" 
    });
  }
  
  const token = authHeader.slice(7);
  
  try {
    // Verify JWT using BetterAuth's JWKS
    const { payload } = await jwtVerify(token, JWKS, {
      issuer: "bechedaw-server",
      audience: "bechedaw-client",
      // clockTolerance: 30, // Allow 30s clock skew
    });
    
    // payload.sub is BetterAuth user ID (STRING, not ObjectId)
    const userId = payload.sub as string;
    
    // Fetch authoritative user record from database
    const user = await db.collection<User>("users").findOne({ 
      _id: userId  // BetterAuth uses string _id
    });
    
    if (!user) {
      return res.status(401).json({ 
        success: false, 
        error: "User not found" 
      });
    }
    
    // Check ban status (applies immediately)
    if (user.isBanned) {
      return res.status(403).json({ 
        success: false, 
        error: "Account has been banned" 
      });
    }
    
    // Attach user and session info to request
    req.user = user;
    req.session = { userId, role: user.role };
    
    next();
  } catch (err) {
    if (err instanceof Error && err.name === "JWTExpired") {
      return res.status(401).json({ 
        success: false, 
        error: "Token expired" 
      });
    }
    return res.status(401).json({ 
      success: false, 
      error: "Invalid token" 
    });
  }
}
```

### Role-Based Middleware

```typescript
// src/middleware/require-role.ts
import { AuthenticatedRequest } from "./require-auth";
import { Response, NextFunction } from "express";

export function requireRole(...allowedRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ 
        success: false, 
        error: "Insufficient permissions" 
      });
    }
    next();
  };
}

// Convenience exports
export const requireAdmin = requireRole("admin");
export const requireSeller = requireRole("seller");
export const requireUser = requireRole("user");
export const requireUserOrSeller = requireRole("user", "seller");
```

### Approved Seller Middleware

```typescript
// src/middleware/require-approved-seller.ts
import { AuthenticatedRequest } from "./require-auth";
import { Response, NextFunction } from "express";

export function requireApprovedSeller(
  req: AuthenticatedRequest, 
  res: Response, 
  next: NextFunction
) {
  if (req.user.role !== "seller" || req.user.sellerStatus !== "approved") {
    return res.status(403).json({ 
      success: false, 
      error: "Seller account not approved",
      sellerStatus: req.user.sellerStatus  // For client to show status page
    });
  }
  next();
}
```

### Ownership Check Helper

```typescript
// src/lib/ownership.ts
import { AuthenticatedRequest } from "../middleware/require-auth";
import { Response, NextFunction } from "express";

export function requireOwnership(
  getResourceUserId: (req: AuthenticatedRequest) => string | Promise<string>
) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const resourceUserId = await getResourceUserId(req);
    
    // Admin can access everything
    if (req.user.role === "admin") return next();
    
    // Users can only access their own resources
    if (req.user._id !== resourceUserId) {
      return res.status(403).json({ 
        success: false, 
        error: "Access denied: not your resource" 
      });
    }
    
    next();
  };
}

// Usage in controller:
// const listing = await listingService.getById(id);
// requireOwnership(() => listing.sellerId)(req, res, next);
```

---

## Registration Flows

### Flow 1: New Buyer Registration ("Buy")

```
Client: POST /api/auth/sign-up/email
  Body: { name, email, password, role: "buy" }
  
Server (BetterAuth):
  1. Create user in 'users' collection
  2. role = "user" (default)
  3. sellerStatus = null
  4. Create session + JWT
  5. Return session cookie + accessToken

Client: Receives session, redirects to /dashboard/user
```

### Flow 2: New Seller Registration ("Sell")

```
Client: POST /api/auth/sign-up/email
  Body: { name, email, password, role: "sell" }
  
Server (BetterAuth + Hook):
  1. Create user in 'users' collection
  2. role = "seller" (set by hook)
  3. sellerStatus = "pending" (set by hook)
  4. Create session + JWT
  5. Hook: Auto-create SellerApplication with minimal info
  6. Return session cookie + accessToken

Client: Receives session, redirects to /dashboard/user (pending seller sees buyer dashboard)
```

**Hook Implementation:**
```typescript
// In BetterAuth config hooks.after
handler: async (ctx) => {
  if (ctx.body.role === "sell") {
    const userId = ctx.user.id;
    await db.collection("users").updateOne(
      { _id: userId },
      { $set: { role: "seller", sellerStatus: "pending" } }
    );
    
    // Create minimal seller application
    await db.collection("sellerApplications").insertOne({
      userId,
      businessName: ctx.body.name, // Use name as initial business name
      businessDescription: null,
      nidDocumentKey: null, // To be added later
      status: "pending",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
}
```

### Flow 3: Existing User Upgrade to Seller

```
User (role=user) visits /dashboard/user/become-seller
  → Submits form: businessName, businessDescription, nidDocument
  
Client: POST /api/seller-applications
  Body: { businessName, businessDescription, nidDocumentKey }
  
Server: seller-application.service.create()
  1. Check user doesn't have pending application
  2. Create SellerApplication with status: "pending"
  3. Return application

Admin reviews at /dashboard/admin/sellers
  → Approve: PATCH /api/seller-applications/:id/approve
  
Server: seller-application.service.approve()
  1. Update application: status="approved", reviewedBy, reviewedAt
  2. Update user: role="seller", sellerStatus="approved", nidDocumentKey
  3. Create notification for user

  → Reject: PATCH /api/seller-applications/:id/reject
  
Server: seller-application.service.reject()
  1. Update application: status="rejected", reviewedBy, reviewedAt, rejectionReason
  2. User remains role="user", sellerStatus=null
  3. Create notification for user
```

### Flow 4: Admin Promotion

```
Admin at /dashboard/admin/users
  → Clicks "Promote to Seller" on user
  
Client: PATCH /api/users/:id/promote
  
Server: user.service.promoteToSeller()
  1. Verify requester is admin
  2. Update user: role="seller", sellerStatus="approved"
  3. No seller application created (direct promotion)
  4. Create notification for user
```

---

## Role Permissions Matrix

| Action | Admin | Approved Seller | Pending/Rejected Seller | User (Buyer) |
|--------|-------|-----------------|------------------------|--------------|
| **Auth** | | | | |
| Register (Buy) | ✅ | ✅ | ✅ | ✅ |
| Register (Sell) | ✅ | ✅ | ✅ | ✅ |
| Login/Logout | ✅ | ✅ | ✅ | ✅ |
| Google OAuth | ✅ | ✅ | ✅ | ✅ |
| **Profile** | | | | |
| View own profile | ✅ | ✅ | ✅ | ✅ |
| Update own profile | ✅ | ✅ | ✅ | ✅ |
| View any user | ✅ | ❌ | ❌ | ❌ |
| **Wishlist** | | | | |
| Manage own wishlist | ✅ | ✅ | ✅ | ✅ |
| **Seller Application** | | | | |
| Submit application | ❌ | ❌ | ❌ | ✅ |
| View own application | ❌ | ✅ | ✅ | ✅ |
| List all applications | ✅ | ❌ | ❌ | ❌ |
| Approve/Reject application | ✅ | ❌ | ❌ | ❌ |
| **Listings** | | | | |
| Browse/Search public | ✅ | ✅ | ✅ | ✅ |
| View details | ✅ | ✅ | ✅ | ✅ |
| Create listing | ✅ | ✅ | ❌ | ❌ |
| Edit own listing | ✅ | ✅ | ❌ | ❌ |
| Delete own listing | ✅ | ✅ | ❌ | ❌ |
| List own listings | ✅ | ✅ | ❌ | ❌ |
| Admin: list all | ✅ | ❌ | ❌ | ❌ |
| Admin: moderate (approve/reject/feature) | ✅ | ❌ | ❌ | ❌ |
| **Orders** | | | | |
| Create order (buy) | ✅ | ✅ | ✅ | ✅ |
| View own purchases | ✅ | ✅ | ✅ | ✅ |
| View own sales | ✅ | ✅ | ❌ | ❌ |
| Cancel order (pending) | ✅ | ✅ | ✅ | ✅ |
| Mark shipped | ✅ | ✅ | ❌ | ❌ |
| Mark delivered (buyer) | ✅ | ✅ | ✅ | ✅ |
| Mark delivered (seller) | ✅ | ❌ | ❌ | ❌ |
| Admin: view all | ✅ | ❌ | ❌ | ❌ |
| Admin: refund | ✅ | ❌ | ❌ | ❌ |
| **Payments** | | | | |
| Initiate payment | ✅ | ✅ | ✅ | ✅ |
| View own payment history | ✅ | ✅ | ✅ | ✅ |
| View sales payment history | ✅ | ✅ | ❌ | ❌ |
| Admin: view all | ✅ | ❌ | ❌ | ❌ |
| SSLCommerz callbacks | Public | Public | Public | Public |
| **Reviews** | | | | |
| Create review (delivered) | ✅ | ✅ | ✅ | ✅ |
| View own reviews | ✅ | ✅ | ✅ | ✅ |
| View seller reviews | ✅ | ✅ | ✅ | ✅ |
| Admin: moderate | ✅ | ❌ | ❌ | ❌ |
| **Categories** | | | | |
| View active | ✅ | ✅ | ✅ | ✅ |
| Admin: CRUD | ✅ | ❌ | ❌ | ❌ |
| **Analytics** | | | | |
| User stats | ✅ | ✅ | ✅ | ✅ |
| Seller stats | ✅ | ✅ | ❌ | ❌ |
| Admin stats | ✅ | ❌ | ❌ | ❌ |
| **Notifications** | | | | |
| View own | ✅ | ✅ | ✅ | ✅ |
| Mark read | ✅ | ✅ | ✅ | ✅ |
| **Admin Actions** | | | | |
| Ban/Unban user | ✅ | ❌ | ❌ | ❌ |
| Promote user to seller | ✅ | ❌ | ❌ | ❌ |
| Suspend seller | ✅ | ❌ | ❌ | ❌ |

---

## Seller Status Transitions

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         SELLER STATUS STATE MACHINE                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│   NEW SELLER REGISTRATION          EXISTING USER UPGRADE                   │
│   ┌─────────────┐                   ┌─────────────┐                        │
│   │  Register   │                   │   User      │                        │
│   │  (role=sell)│                   │  (role=user)│                        │
│   └──────┬──────┘                   └──────┬──────┘                        │
│          │                                 │                               │
│          ▼                                 ▼                               │
│   ┌─────────────┐                   ┌─────────────┐                        │
│   │  role=seller│                   │  Submit     │                        │
│   │  status=    │                   │  Application│                        │
│   │  pending    │                   └──────┬──────┘                        │
│   └──────┬──────┘                          │                               │
│          │                                 │                               │
│    ┌─────┴─────┐                     ┌─────┴─────┐                        │
│    │           │                     │           │                        │
│    ▼           ▼                     ▼           ▼                        │
│┌───────┐   ┌────────┐           ┌────────┐ ┌────────┐                     │
││Approved│   │Rejected│           │Approved│ │Rejected│                     │
│└───┬───┘   └────┬───┘           └────┬───┘ └────┬───┘                     │
│    │           │                      │         │                          │
│    ▼           ▼                      ▼         ▼                          │
│role=seller   role=seller           role=seller role=user                  │
│status=       status=rejected        status=    status=null                │
│approved                          approved                                    │
│    │           │                      │         │                          │
│    │           │  SUSPEND            │         │                          │
│    └─────┬─────┘  (Admin action)     │         │                          │
│          │                          │         │                          │
│          ▼                          ▼         ▼                          │
│   ┌─────────────┐              ┌─────────────┐                           │
│   │  Suspended  │              │  (stays)    │                           │
│   │ status=suspended       │  (stays)    │                           │
│   └─────────────┘              └─────────────┘                           │
│          │                                                                   
│          │  (Can be un-suspended by admin)                                 
│          ▼                                                                   
│   ┌─────────────┐                                                          
│   │  Re-approve │                                                          
│   │ status=     │                                                          
│   │ approved    │                                                          
│   └─────────────┘                                                          
│                                                                             │
│   BAN (separate from seller status):                                       │
│   - Sets isBanned = true                                                   │
│   - Removes active listings from public                                    │
│   - Blocks all access                                                      │
│   - Independent of sellerStatus                                            │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Seller Status Field Values

| Status | Role | Can Create Listings | Dashboard Access | Description |
|--------|------|---------------------|------------------|-------------|
| `null` | `user` | ❌ | `/dashboard/user` | Regular buyer |
| `pending` | `seller` | ❌ | `/dashboard/user` (status page) | Awaiting admin approval |
| `approved` | `seller` | ✅ | `/dashboard/seller` | Full seller access |
| `rejected` | `seller` | ❌ | `/dashboard/user` (status page) | Rejected at registration |
| `rejected` | `user` | ❌ | `/dashboard/user` | Rejected upgrade |
| `suspended` | `seller` | ❌ | `/dashboard/user` (status page) | Admin suspended |
| `banned` | any | ❌ | None (403) | `isBanned = true` |

---

## Account Ban Behavior

- **Ban** (`isBanned = true`): Complete account lockout
  - User cannot login (BetterAuth blocks)
  - All active listings removed from public marketplace
  - All pending orders cancelled
  - Separate from seller suspension
  
- **Suspend Seller** (`sellerStatus = suspended`):
  - Seller cannot create/manage listings
  - Active listings removed from public
  - Can still access buyer features via `/dashboard/user`
  - Admin can re-approve

- **Unban**: Sets `isBanned = false`, user can login again

---

## Session Lifecycle

| Event | Behavior |
|-------|----------|
| Login | BetterAuth creates session cookie + JWT access token |
| Page Refresh | Next.js layout reads session from cookie via `authClient.getSession()` |
| API Call | Client attaches `accessToken` as Bearer token |
| Token Expiry (7d) | BetterAuth client auto-refreshes via session cookie |
| Logout | BetterAuth clears session cookie, invalidates server session |
| Ban/Suspend | Next request: middleware reads fresh user from DB, blocks immediately |
| Role Change | Next request: middleware reads fresh user from DB, applies new permissions |

---

## Security Considerations

1. **Never trust client-provided roles** - Server sets `role` and `sellerStatus`
2. **Always re-read user from DB** on protected requests - ensures bans/status changes apply immediately
3. **JWT verification** via JWKS - validates signature, issuer, audience, expiry
4. **Server-controlled fields** (`role`, `sellerStatus`, `isBanned`, `businessName`, `nidDocumentKey`) have `input: false` in BetterAuth config
5. **Password hashing** - BetterAuth handles in `accounts` collection, never in `users`
6. **HTTPS only in production** - Secure cookies, secure JWKS endpoint
7. **Rate limiting** on auth endpoints - prevent brute force

---

## Related Documents

- [Architecture](02-architecture.md)
- [Database Design](04-database.md)
- [Domain Workflows](06-domain-workflows.md)
- [Security](08-security.md)
- [API Specification](api/openapi.yaml)