# Bechedaw Server - Architecture Reference

This document serves as the authoritative architecture reference for the Bechedaw server.

## System Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                      BECHEDAW.COM ARCHITECTURE                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌──────────────────┐         HTTPS          ┌────────────────┐ │
│  │  bechedaw-client │◀──────────────────────▶│  bechedaw-server │ │
│  │   (Next.js 15)   │   /api/* rewrites      │   (Express.js)   │ │
│  └────────┬─────────┘                        └────────┬────────┘ │
│           │                                           │          │
│           ▼                                           ▼          │
│  ┌──────────────────┐  ┌───────────────┐    ┌────────────────┐  │
│  │   Browser        │  │  MongoDB      │    │  External APIs   │  │
│  │   (User Agent)   │  │  Replica Set  │    │                  │  │
│  └──────────────────┘  └───────────────┘    │  • SSLCommerz    │  │
│                                              │  • Google Gemini │  │
│                                              │  • ImgBB         │  │
│                                              │  • S3/Local      │  │
│                                              └────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Communication Patterns

### Client → Server
- Next.js rewrites `/api/*` → Express server
- All API calls include `Authorization: Bearer <JWT>` header
- Session cookie (`better-auth.session_token`) sent for BetterAuth session validation

### Request Flow
```
1. Browser → Next.js (App Router)
2. Next.js rewrites /api/* → Express server
3. Express middleware: CORS → Helmet → Rate Limit → Request ID
4. BetterAuth JWT verification (JWKS)
5. Role/Seller status checks (RBAC)
6. Module route → Controller → Service → Repository
7. MongoDB operations (native driver)
8. Response → Client → Browser
```

## Modular Monolith Structure

Each domain module follows the **routes → controller → service → repository** pattern:

```
src/modules/{domain}/
├── {domain}.routes.ts      # Express router, endpoint definitions
├── {domain}.controller.ts  # Request/response handling, HTTP concerns
├── {domain}.service.ts     # Business logic, orchestration, transactions
├── {domain}.repository.ts  # Database operations only
├── {domain}.model.ts       # TypeScript interfaces, DB document types
└── {domain}.validation.ts  # Zod schemas for request validation
```

### Flow Rules
1. **Routes** → Controller (HTTP layer)
2. **Controller** → Service (business logic)
3. **Service** → Repository (data access)
4. **Repository** → MongoDB (only layer touching DB)
5. **Never**: Controller → Repository, Service → Controller, Routes → Service

### Module Dependencies
```
Shared (config, lib, middleware, infrastructure)
       │
       ▼
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│    auth     │────▶│    user     │◀───▶│  seller-    │
│ (BetterAuth)     │             │     │  application│
└─────────────┘     └──────┬──────┘     └──────┬──────┘
                           │                    │
                           ▼                    ▼
                    ┌─────────────┐     ┌─────────────┐
                    │  category   │     │  listing    │
                    └──────┬──────┘     └──────┬──────┘
                           │                    │
                           ▼                    ▼
                    ┌─────────────┐     ┌─────────────┐
                    │   order     │◀───▶│  payment    │
                    └──────┬──────┘     └──────┬──────┘
                           │                    │
                           ▼                    ▼
                    ┌─────────────┐     ┌─────────────┐
                    │  review     │     │notification │
                    └──────┬──────┘     └──────┬──────┘
                           │                    │
                           └────────┬───────────┘
                                    ▼
                           ┌─────────────┐
                           │  analytics  │
                           └─────────────┘
```

## External Integrations

| Service | Purpose | Security |
|---------|---------|----------|
| **BetterAuth** | Authentication & sessions | JWT + JWKS |
| **SSLCommerz** | Payment gateway (Bangladesh) | Server-side validation, IPN |
| **Google Gemini** | AI Shopping Assistant | API key in backend only |
| **ImgBB** | Public listing images | API key in backend only |
| **Private Storage (S3/Local)** | NID/documents | Signed URLs, admin-only |

## Data Flow Examples

### Purchase Flow (Critical Path)
```
1. Buyer → POST /api/orders { listingId, shippingAddress }
   → order.service.createWithReservation()  // MONGODB TRANSACTION
     → Find listing (status: active)
     → Update listing: status=reserved, reservedUntil=now+15min, reservedBy=buyerId
     → Create order: status=pending, paymentStatus=unpaid, listingSnapshot
     → Create payment: status=pending
     → Notify seller
   → Return orderId + payment init data

2. Frontend → POST /api/payments/init { orderId }
   → payment.service.init()
     → Call SSLCommerz init API
     → Return redirect URL

3. SSLCommerz → POST /api/payments/success (callback)
   → payment.controller.successCallback()
   → payment.service.handleSuccess()
     → Validate with SSLCommerz validation API
     → If valid: MONGODB TRANSACTION
       → Update payment: status=paid
       → Update order: status=confirmed, paymentStatus=paid
       → Update listing: status=sold
       → Notify seller & buyer
   → Redirect to /payment/success
```

### Reservation Expiry (Background Worker)
```
CRON: */5 * * * *
  → Find listings: status=reserved AND reservedUntil < now
  → For each:
    → Check order: status=pending AND paymentStatus=unpaid
    → If payment.paid → LOG INCONSISTENCY, do not release
    → Else: Release listing → active, cancel order, fail payment, notify buyer
```

## Security Boundaries

| Boundary | Protection |
|----------|------------|
| Client → Server | HTTPS, CORS, Helmet, Rate Limiting |
| API Authentication | BetterAuth JWT via JWKS |
| Authorization | RBAC middleware (role, sellerStatus, ownership) |
| Input Validation | Zod schemas on all mutating endpoints |
| Payment Security | Server-side SSLCommerz validation, idempotent callbacks |
| Document Privacy | Private storage, signed URLs, admin-only access |
| Database | MongoDB Replica Set, connection pooling, no raw queries in controllers |

---

## Related Documents
- [Project Overview](00-project-overview.md)
- [Database Design](04-database.md)
- [Authentication & RBAC](05-authentication-rbac.md)
- [Domain Workflows](06-domain-workflows.md)
- [Integrations](07-integrations.md)
- [Security](08-security.md)