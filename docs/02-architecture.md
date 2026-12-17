# Bechedaw.com - System Architecture

## Purpose

This document describes the overall system architecture, client-server communication patterns, modular monolith structure, and external integrations for the Bechedaw.com marketplace.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           BECHEDAW.COM ARCHITECTURE                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  ┌──────────────────┐         HTTPS          ┌──────────────────┐          │
│  │  bechedaw-client │◀──────────────────────▶│  bechedaw-server │          │
│  │   (Next.js 15)   │   /api/* rewrites      │   (Express.js)   │          │
│  └────────┬─────────┘                        └────────┬─────────┘          │
│           │                                           │                   │
│           │                    ┌──────────────────────┤                   │
│           │                    │                      │                   │
│           ▼                    ▼                      ▼                   │
│  ┌──────────────────┐  ┌───────────────┐    ┌──────────────────┐          │
│  │   Browser        │  │  MongoDB      │    │  External APIs   │          │
│  │   (User Agent)   │  │  Replica Set  │    │                  │          │
│  └──────────────────┘  └───────────────┘    │  • SSLCommerz    │          │
│                                              │  • Google Gemini │          │
│                                              │  • ImgBB         │          │
│                                              │  • S3/Local      │          │
│                                              └──────────────────┘          │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Client-Server Communication

### Next.js Rewrites

The Next.js client proxies all `/api/*` requests to the Express server:

```typescript
// next.config.ts
module.exports = {
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${process.env.NEXT_PUBLIC_SERVER_URL}/api/:path*`,
      },
    ];
  },
};
```

### Request Flow

```
1. Browser → Next.js (App Router)
2. Next.js rewrites /api/* → Express server
3. Express middleware: CORS, Helmet, Rate Limit, Request ID
4. BetterAuth JWT verification (JWKS)
5. Role/Seller status checks (RBAC)
6. Module route → Controller → Service → Repository
7. MongoDB operations (native driver)
8. Response → Client → Browser
```

### Authentication Flow

```
┌─────────┐     1. Credentials      ┌──────────────┐     2. Set Cookie      ┌─────────┐
│ Browser │ ──────────────────────▶ │  BetterAuth  │ ─────────────────────▶ │ Browser │
└─────────┘                          │  (Express)   │   better-auth.session  └─────────┘
       │                             └──────┬───────┘       _token cookie      │
       │                                    │                            │
       │ 3. Request with cookie             │                            │
       ├────────────────────────────────────┤                            │
       │                                    ▼                            │
       │                          ┌─────────────────┐                   │
       │                          │  Express JWT    │                   │
       │                          │  Middleware     │                   │
       │                          │  (JWKS verify)  │                   │
       │                          └────────┬────────┘                   │
       │                                   │                            │
       │ 4. Attach user to request         │                            │
       │◀──────────────────────────────────┤                            │
       │                                   │                            │
       │ 5. For API calls:                 │                            │
       │    Read session.accessToken       │                            │
       │    Send Authorization: Bearer     │                            │
       ▼                                   ▼                            ▼
```

## Modular Monolith Structure

### Module Pattern

Each domain module follows strict separation of concerns:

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
┌─────────────┐
│   Shared    │  (config, lib, middleware, infrastructure)
└──────┬──────┘
       │
       ▼
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│    auth     │────▶│    user     │◀───▶│  seller-    │
│  (BetterAuth)     │             │     │  application│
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

## Domain Modules

### 1. Auth Module (`src/modules/auth/`)
- BetterAuth routes mounted at `/api/auth/*`
- Registration, login, logout, session, social login
- No custom controller/service - uses BetterAuth directly

### 2. User Module (`src/modules/user/`)
- Profile CRUD (own profile)
- Wishlist management (array in user document)
- Admin: user listing, ban/unban, promote to seller
- RBAC: `requireAuth` + ownership checks

### 3. Seller Application Module (`src/modules/seller-application/`)
- Submit application (user → pending seller)
- Get own application status
- Admin: list, approve, reject applications
- On approve: `role=seller`, `sellerStatus=approved`

### 4. Category Module (`src/modules/category/`)
- Public: list active categories
- Admin: full CRUD
- Prevent deletion if listings exist

### 5. Listing Module (`src/modules/listing/`)
- Public: search, filter, sort, paginate, featured, details
- Seller: create (pending), list own, edit (active→pending), soft delete
- Admin: list all, approve/reject/feature, hard delete
- Status machine: `pending` → `active`/`rejected` → `reserved` → `sold`

### 6. Order Module (`src/modules/order/`)
- Create order + atomic listing reservation (MongoDB transaction)
- Buyer: list purchases, view details, cancel (pending only), mark delivered
- Seller: list sales, view details, mark shipped, mark delivered
- Admin: list all, refund
- Status machine: `pending` → `confirmed` → `shipped` → `delivered` / `cancelled` / `refunded`

### 7. Payment Module (`src/modules/payment/`)
- Initiate SSLCommerz payment for order
- Callbacks: success, fail, cancel, IPN (server-to-server)
- Server-side validation with SSLCommerz validation API
- Idempotent callback processing
- Payment status machine: `unpaid` → `pending` → `paid`/`failed` → `refunded`

### 8. Review Module (`src/modules/review/`)
- Public: seller reviews, testimonials for homepage
- Buyer: create review (delivered orders only, once per order)
- Buyer: list own reviews
- Admin: list all, delete abusive

### 9. Notification Module (`src/modules/notification/`)
- List notifications (pagination, unread filter)
- Mark one/all as read
- Created by domain events (listing moderated, order placed, payment success, etc.)

### 10. Analytics Module (`src/modules/analytics/`)
- Aggregation pipelines for 3 dashboards
- User: orders, spending, wishlist, recent orders/reviews
- Seller: listings stats, sales, revenue, pending shipments
- Admin: platform-wide stats, trends, seller applications

### 11. Upload Module (`src/modules/upload/`)
- Public images → ImgBB (listing images)
- Private documents → S3/Local with signed URLs (NID/documents)
- Admin-only access to private documents

### 12. AI Assistant Module (`src/modules/ai-assistant/`)
- Gemini integration for shopping assistance
- Search listings for context
- FAQ knowledge base
- Endpoint: `POST /api/ai-assistant/chat`

## External Integrations

### SSLCommerz (Payment Gateway)

```
┌─────────┐     1. Init Payment      ┌─────────────┐     2. Redirect URL     ┌─────────┐
│ Browser │ ──────────────────────▶ │  Express    │ ─────────────────────▶ │ Browser │
└─────────┘                          │  (payment   │                          └─────────┘
       │                             │   service)  │                          │
       │                             └──────┬──────┘                          │
       │                                    │                                 │
       │ 3. User pays on SSLCommerz         │                                 │
       │◀───────────────────────────────────┤                                 │
       │                                    │                                 │
       │ 4. Callback (success/fail/cancel)  │                                 │
       │ ─────────────────────────────────▶ │                                 │
       │                                    │                                 │
       │ 5. IPN (server-to-server)          │                                 │
       │ ─────────────────────────────────▶ │                                 │
       │                                    │                                 │
       │ 6. Server validates with SSLCommerz│                                 │
       │ ◀────────────────────────────────▶ │                                 │
       │                                    │                                 │
       │ 7. Update order/payment/listing    │                                 │
       │                                    ▼                                 │
```

### Google Gemini (AI Assistant)

```
┌─────────┐     1. Chat Message      ┌─────────────┐     2. Search Listings   ┌─────────┐
│ Browser │ ──────────────────────▶ │  Express    │ ──────────────────────▶ │ MongoDB │
└─────────┘                          │  (ai-asst)  │                          └─────────┘
       │                             └──────┬──────┘                                 │
       │                                    │                                        │
       │ 3. Build context + prompt          │                                        │
       │◀───────────────────────────────────┤                                        │
       │                                    │                                        │
       │ 4. Call Gemini API                 │                                        │
       │ ◀────────────────────────────────▶ │                                        │
       │                    Google Gemini   │                                        │
       │                                    │                                        │
       │ 5. Return response                 │                                        │
       ◀────────────────────────────────────┤                                        │
```

### ImgBB (Public Images)

- Upload listing images → ImgBB
- Returns public URLs
- Used in listing creation/editing

### Private Document Storage (NID/Documents)

```
┌─────────┐     1. Upload Document    ┌─────────────┐     2. Store in S3       ┌─────────┐
│ Browser │ ──────────────────────▶ │  Express    │ ─────────────────────▶ │  S3/    │
└─────────┘                          │  (upload)   │                          │ Local   │
       │                             └──────┬──────┘                          └─────────┘
       │                                    │
       │ 3. Store object key in DB          │
       │◀───────────────────────────────────┤
       │                                    │
       │ 4. Admin requests view             │
       │ ─────────────────────────────────▶ │
       │                                    │
       │ 5. Generate signed URL             │
       │ ◀────────────────────────────────▶ │
       │                                    │
       │ 6. Return signed URL               │
       ◀────────────────────────────────────┤
```

## Data Flow Examples

### Listing Creation Flow

```
Seller (approved) → POST /api/listings
  → listing.controller.create()
  → listing.service.create()
    → Validate sellerStatus === approved
    → Create listing with status: "pending"
    → listing.repository.create()
  → Return created listing
```

### Purchase Flow (Critical Path)

```
1. Buyer → POST /api/orders { listingId, shippingAddress }
   → order.controller.create()
   → order.service.createWithReservation()  // MONGODB TRANSACTION
     → Find listing (status: active)
     → Update listing: status=reserved, reservedUntil=now+15min, reservedBy=buyerId
     → Create order: status=pending, paymentStatus=unpaid, listingSnapshot
     → Create payment: status=pending
     → Create notification for seller
   → Return order + payment init data

2. Frontend → POST /api/payments/init { orderId }
   → payment.controller.init()
   → payment.service.init()
     → Call SSLCommerz init API
     → Return payment URL
   → Redirect to SSLCommerz

3. SSLCommerz → POST /api/payments/success (callback)
   → payment.controller.successCallback()
   → payment.service.handleSuccess()
     → Validate with SSLCommerz validation API
     → If valid: MONGODB TRANSACTION
       → Update payment: status=paid
       → Update order: status=confirmed, paymentStatus=paid
       → Update listing: status=sold
       → Create notification for seller
     → If invalid/already sold: flag payment for refund
   → Redirect to /payment/success

4. Seller → PATCH /api/orders/:id/ship
   → order.controller.ship()
   → order.service.ship()
     → Update order: status=shipped
     → Create notification for buyer

5. Buyer → PATCH /api/orders/:id/deliver
   → order.controller.deliver()
   → order.service.deliver()
     → Update order: status=delivered
     → Enable review creation
```

### Reservation Expiry Flow (Background Worker)

```
Background Job (runs every 5 minutes)
  → Find listings with status=reserved AND reservedUntil < now
  → For each listing:
    → Check associated order
    → If order.status === "pending" AND order.paymentStatus === "unpaid":
      → Update listing: status=active, unset reservedUntil, reservedBy
      → Update order: status=cancelled, cancelledBy="system"
      → Update payment: status=failed
      → Create notification for buyer
    → Else if order.paymentStatus === "paid":
      → Do nothing (payment succeeded, listing will be sold)
    → Else:
      → Log for manual review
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
| Secrets | Environment variables only, never in code |

## Deployment Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        PRODUCTION                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐     ┌──────────────┐     ┌──────────────┐    │
│  │   CDN/Edge   │     │  Load        │     │  App Servers │    │
│  │  (Vercel/    │────▶│  Balancer    │────▶│  (Express)   │    │
│  │   Cloudflare)│     │              │     │  x N replicas│    │
│  └──────────────┘     └──────────────┘     └──────┬───────┘    │
│                                                    │            │
│                              ┌─────────────────────┼───────────┐│
│                              ▼                     ▼           ▼│
│                       ┌──────────────┐      ┌──────────────┐  │
│                       │  MongoDB     │      │  External    │  │
│                       │  Atlas/RS    │      │  APIs        │  │
│                       │  (Primary +  │      │  (SSLCommerz,│  │
│                       │   Secondaries)│     │   Gemini,    │  │
│                       └──────────────┘      │   ImgBB, S3) │  │
│                                             └──────────────┘  │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### MongoDB Replica Set Requirement

**Transactions require a Replica Set**. Configuration:
- Development: Docker Compose with 3-node replica set
- Production: MongoDB Atlas (managed replica set) or self-hosted RS

### Environment-Specific Config

| Config | Development | Production |
|--------|-------------|------------|
| MongoDB | Local Docker RS | Atlas/Managed RS |
| SSLCommerz | Sandbox | Live |
| CORS | localhost:3000 | Production domain |
| Rate Limits | Relaxed | Strict |
| Logging | Console/Pretty | JSON/Structured |
| SSL | Self-signed | Valid certs |

## Related Documents

- [Folder Structure](03-folder-structure.md)
- [Database Design](04-database.md)
- [Authentication & RBAC](05-authentication-rbac.md)
- [Domain Workflows](06-domain-workflows.md)
- [Integrations](07-integrations.md)
- [Security](08-security.md)