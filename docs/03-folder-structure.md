# Bechedaw.com - Folder Structure

## Purpose

Defines the complete, final folder structure for both the client (Next.js) and server (Express.js) repositories. This is the authoritative reference for project organization.

---

## Server Repository: `bechedaw-server/`

```
bechedaw-server/
├── .github/
│   └── workflows/              # CI/CD pipelines (planned)
├── docs/
│   ├── README.md               # Documentation index
│   ├── requirements.md         # Original project requirements
│   ├── 00-project-overview.md
│   ├── 01-requirements-traceability.md
│   ├── 02-architecture.md
│   ├── 03-folder-structure.md  # This file
│   ├── 04-database.md
│   ├── 05-authentication-rbac.md
│   ├── 06-domain-workflows.md
│   ├── 07-integrations.md
│   ├── 08-security.md
│   ├── 09-testing.md
│   ├── 10-deployment.md
│   ├── 11-implementation-roadmap.md
│   ├── api/
│   │   └── openapi.yaml        # Authoritative OpenAPI 3.1 spec
│   └── decisions/
│       ├── ADR-001-authentication.md
│       ├── ADR-002-role-management.md
│       ├── ADR-003-order-payment.md
│       ├── ADR-004-database-id-strategy.md
│       ├── ADR-005-private-document-storage.md
│       └── ADR-006-api-contract.md
├── src/
│   ├── config/
│   │   ├── env.ts              # Zod-validated environment schema
│   │   ├── db.ts               # MongoDB connection pool (singleton)
│   │   └── cors.ts             # CORS configuration
│   ├── lib/
│   │   ├── auth.ts             # BetterAuth setup (MongoDB adapter + JWT plugin)
│   │   ├── roles.ts            # Role constants, permissions matrix
│   │   ├── http-error.ts       # Custom error classes (BadRequest, Unauthorized, Forbidden, NotFound, Conflict)
│   │   ├── api-response.ts     # Standard response envelope { success, data, error, meta }
│   │   ├── pagination.ts       # Pagination helpers (cursor + offset)
│   │   ├── jwks.ts             # JWKS caching + key rotation handler
│   │   └── crypto.ts           # Token utilities
│   ├── middleware/
│   │   ├── require-auth.ts     # Verify JWT via JWKS, load user from DB, check isBanned
│   │   ├── require-role.ts     # Role-based guard (admin, user, seller)
│   │   ├── require-approved-seller.ts  # Guard: role=seller AND sellerStatus=approved
│   │   ├── validate.ts         # Zod validation middleware (body, query, params)
│   │   ├── rate-limit.ts       # Rate limiting (auth, payment, AI, upload)
│   │   ├── error-handler.ts    # Centralized error handler
│   │   └── request-id.ts       # Request correlation ID
│   ├── infrastructure/
│   │   ├── sslcommerz/
│   │   │   ├── client.ts       # SSLCommerz API client
│   │   │   ├── validation.ts   # Server-side payment validation
│   │   │   └── types.ts        # SSLCommerz request/response types
│   │   ├── gemini/
│   │   │   ├── client.ts       # Gemini API client
│   │   │   ├── prompts.ts      # System prompts for shopping assistant
│   │   │   └── types.ts
│   │   ├── imgbb/
│   │   │   ├── client.ts       # ImgBB upload (public listing images only)
│   │   │   └── types.ts
│   │   └── storage/
│   │       ├── private.ts      # Private document storage (S3/local with signed URLs)
│   │       └── types.ts
│   ├── modules/
│   │   ├── auth/               # BetterAuth routes mounted at /api/auth/*
│   │   ├── user/
│   │   │   ├── user.routes.ts
│   │   │   ├── user.controller.ts
│   │   │   ├── user.service.ts
│   │   │   ├── user.repository.ts
│   │   │   ├── user.model.ts
│   │   │   └── user.validation.ts
│   │   ├── seller-application/
│   │   │   ├── sa.routes.ts
│   │   │   ├── sa.controller.ts
│   │   │   ├── sa.service.ts
│   │   │   ├── sa.repository.ts
│   │   │   ├── sa.model.ts
│   │   │   └── sa.validation.ts
│   │   ├── category/
│   │   │   ├── category.routes.ts
│   │   │   ├── category.controller.ts
│   │   │   ├── category.service.ts
│   │   │   ├── category.repository.ts
│   │   │   ├── category.model.ts
│   │   │   └── category.validation.ts
│   │   ├── listing/
│   │   │   ├── listing.routes.ts
│   │   │   ├── listing.controller.ts
│   │   │   ├── listing.service.ts
│   │   │   ├── listing.repository.ts
│   │   │   ├── listing.model.ts
│   │   │   └── listing.validation.ts
│   │   ├── order/
│   │   │   ├── order.routes.ts
│   │   │   ├── order.controller.ts
│   │   │   ├── order.service.ts
│   │   │   ├── order.repository.ts
│   │   │   ├── order.model.ts
│   │   │   └── order.validation.ts
│   │   ├── payment/
│   │   │   ├── payment.routes.ts
│   │   │   ├── payment.controller.ts
│   │   │   ├── payment.service.ts
│   │   │   ├── payment.repository.ts
│   │   │   ├── payment.model.ts
│   │   │   └── payment.validation.ts
│   │   ├── review/
│   │   │   ├── review.routes.ts
│   │   │   ├── review.controller.ts
│   │   │   ├── review.service.ts
│   │   │   ├── review.repository.ts
│   │   │   ├── review.model.ts
│   │   │   └── review.validation.ts
│   │   ├── notification/
│   │   │   ├── notification.routes.ts
│   │   │   ├── notification.controller.ts
│   │   │   ├── notification.service.ts
│   │   │   ├── notification.repository.ts
│   │   │   ├── notification.model.ts
│   │   │   └── notification.validation.ts
│   │   ├── analytics/
│   │   │   ├── analytics.routes.ts
│   │   │   ├── analytics.controller.ts
│   │   │   ├── analytics.service.ts
│   │   │   └── pipelines/
│   │   │       ├── user.pipeline.ts
│   │   │       ├── seller.pipeline.ts
│   │   │       └── admin.pipeline.ts
│   │   ├── upload/
│   │   │   ├── upload.routes.ts
│   │   │   ├── upload.controller.ts
│   │   │   ├── upload.service.ts
│   │   │   └── upload.validation.ts
│   │   └── ai-assistant/
│   │       ├── ai.routes.ts
│   │       ├── ai.controller.ts
│   │       ├── ai.service.ts
│   │       ├── ai.repository.ts      # Searches listings for context
│   │       ├── ai.model.ts
│   │       └── ai.validation.ts
│   ├── routes/
│   │   └── index.ts              # Mounts all module routers under /api
│   ├── scripts/
│   │   ├── seed-admin.ts         # Idempotent admin creation
│   │   ├── seed-categories.ts    # Idempotent category seeding
│   │   ├── seed-demo.ts          # Demo users/listings (dev only)
│   │   └── create-indexes.ts     # MongoDB index creation
│   ├── types/
│   │   ├── express.d.ts          # Extend Request with user, session
│   │   ├── sslcommerz.d.ts
│   │   └── better-auth.d.ts      # BetterAuth type extensions
│   ├── app.ts                    # Express app: middleware, routes, error handler
│   └── server.ts                 # Entry point: DB connect → listen
├── tests/
│   ├── unit/
│   │   ├── modules/
│   │   │   ├── user/
│   │   │   ├── listing/
│   │   │   ├── order/
│   │   │   ├── payment/
│   │   │   ├── review/
│   │   │   └── ai-assistant/
│   │   └── lib/
│   ├── integration/
│   │   ├── auth.test.ts
│   │   ├── listing-moderation.test.ts
│   │   ├── order-payment-flow.test.ts
│   │   ├── seller-approval.test.ts
│   │   ├── review-authorization.test.ts
│   │   ├── duplicate-payment.test.ts
│   │   ├── reservation-race-condition.test.ts
│   │   └── dashboard-role-access.test.ts
│   ├── fixtures/
│   │   ├── users.ts
│   │   ├── listings.ts
│   │   └── orders.ts
│   └── setup.ts                  # Test DB setup/teardown
├── .env.example                  # Environment variable template
├── .env.local                    # Local overrides (gitignored)
├── .gitignore
├── AGENTS.md                     # Agent instructions
├── README.md                     # Project README
├── package.json
├── tsconfig.json
├── jest.config.ts
├── docker-compose.yml            # MongoDB Replica Set for dev
└── openapi.json                  # Generated OpenAPI spec (from source)
```

### Key Directories Explained

| Directory | Purpose |
|-----------|---------|
| `src/config/` | Environment validation, DB connection singleton |
| `src/lib/` | Shared utilities: BetterAuth, errors, responses, JWKS |
| `src/middleware/` | Express middleware chain: auth, RBAC, validation, rate limit |
| `src/infrastructure/` | External service clients (SSLCommerz, Gemini, ImgBB, Storage) |
| `src/modules/` | Domain modules following routes→controller→service→repository |
| `src/routes/` | Single entry point mounting all module routers |
| `src/scripts/` | Idempotent seed scripts and index creation |
| `src/types/` | TypeScript declaration merging for Express, BetterAuth |
| `tests/` | Unit and integration tests mirroring src structure |
| `docs/` | All architecture and design documentation |
| `docs/api/` | OpenAPI specification (source of truth) |
| `docs/decisions/` | Architecture Decision Records |

---

## Client Repository: `bechedaw-client/`

```
bechedaw-client/
├── .github/
│   └── workflows/              # CI/CD pipelines (planned)
├── docs/
│   ├── README.md               # Client documentation index
│   ├── 01-frontend-architecture.md
│   ├── 02-folder-structure.md  # This file (client section)
│   ├── 03-routes-navigation.md
│   ├── 04-components.md
│   ├── 05-design-system.md
│   ├── 06-auth-session-api-integration.md
│   ├── 07-testing.md
│   └── 08-deployment.md
├── public/
│   ├── logo.svg
│   ├── favicon.ico
│   └── images/
├── src/
│   ├── app/                    # Next.js App Router (root layout at src/app)
│   │   ├── (site)/             # Public layout with Navbar + Footer
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx                    # Home
│   │   │   ├── listings/
│   │   │   │   ├── page.tsx                # Browse listings
│   │   │   │   └── [id]/page.tsx           # Listing details
│   │   │   ├── categories/
│   │   │   │   ├── page.tsx                # All categories
│   │   │   │   └── [id]/page.tsx           # Category listings
│   │   │   ├── about/page.tsx
│   │   │   ├── contact/page.tsx
│   │   │   ├── terms/page.tsx
│   │   │   ├── become-seller/page.tsx      # Info page for visitors
│   │   │   ├── checkout/
│   │   │   │   └── [listingId]/page.tsx    # Shipping + payment init
│   │   │   ├── payment/
│   │   │   │   ├── success/page.tsx
│   │   │   │   ├── fail/page.tsx
│   │   │   │   └── cancel/page.tsx
│   │   │   └── unauthorized/page.tsx
│   │   ├── (auth)/             # Auth layout (no navbar/footer)
│   │   │   ├── layout.tsx
│   │   │   ├── login/page.tsx
│   │   │   └── register/page.tsx           # Role selection: Buy or Sell
│   │   ├── dashboard/
│   │   │   ├── layout.tsx                # Server-side session check + role redirect
│   │   │   ├── page.tsx                  # Redirect to role-specific dashboard
│   │   │   ├── user/                     # Buyer dashboard (also for pending/rejected sellers)
│   │   │   │   ├── layout.tsx            # Sidebar + header for user
│   │   │   │   ├── page.tsx              # Overview: stats + recent orders/reviews
│   │   │   │   ├── orders/
│   │   │   │   │   ├── page.tsx          # My orders list
│   │   │   │   │   └── [id]/page.tsx     # Order details + actions
│   │   │   │   ├── wishlist/page.tsx     # Saved listings
│   │   │   │   ├── reviews/page.tsx      # My reviews
│   │   │   │   ├── payments/page.tsx     # Payment history
│   │   │   │   ├── become-seller/page.tsx # Seller application form + status
│   │   │   │   └── profile/page.tsx      # Profile management
│   │   │   ├── seller/                   # Approved seller dashboard
│   │   │   │   ├── layout.tsx            # Sidebar + header; status banner if not approved
│   │   │   │   ├── page.tsx              # Overview: listings stats + sales + revenue
│   │   │   │   ├── listings/
│   │   │   │   │   ├── page.tsx          # My listings (active/pending/sold)
│   │   │   │   │   ├── create/page.tsx
│   │   │   │   │   └── [id]/edit/page.tsx
│   │   │   │   ├── sales/page.tsx        # Orders received (ship/deliver actions)
│   │   │   │   ├── purchases/
│   │   │   │   │   ├── page.tsx          # My purchases (buyer view)
│   │   │   │   │   └── [id]/page.tsx
│   │   │   │   ├── wishlist/page.tsx     # Reuse buyer wishlist
│   │   │   │   ├── payments/page.tsx     # Sales payment history
│   │   │   │   └── profile/page.tsx      # Business + personal profile
│   │   │   └── admin/                    # Admin dashboard
│   │   │       ├── layout.tsx            # Admin sidebar + header
│   │   │       ├── page.tsx              # Platform analytics overview
│   │   │       ├── users/
│   │   │       │   ├── page.tsx          # Manage users (ban/promote)
│   │   │       │   └── [id]/page.tsx     # User details + orders
│   │   │       ├── sellers/
│   │   │       │   ├── page.tsx          # Manage sellers + applications
│   │   │       │   └── [id]/page.tsx     # Seller details + listings + sales
│   │   │       ├── listings/page.tsx     # All listings (moderate/feature)
│   │   │       ├── categories/page.tsx   # Category CRUD
│   │   │       ├── orders/
│   │   │       │   ├── page.tsx          # All orders (refund)
│   │   │       │   └── [id]/page.tsx
│   │   │       ├── transactions/page.tsx # All payments
│   │   │       ├── reviews/page.tsx      # Moderate reviews
│   │   │       └── analytics/page.tsx    # Detailed admin analytics
│   │   ├── layout.tsx                    # Root layout (providers, fonts)
│   │   ├── globals.css
│   │   ├── loading.tsx
│   │   ├── error.tsx
│   │   ├── global-error.tsx
│   │   └── not-found.tsx
│   ├── components/
│   │   ├── ui/                           # ShadCN components (generated)
│   │   ├── site/
│   │   │   ├── Navbar.tsx
│   │   │   ├── Footer.tsx
│   │   │   ├── Logo.tsx
│   │   │   ├── SearchBar.tsx
│   │   │   ├── MobileMenu.tsx
│   │   │   └── UserMenu.tsx
│   │   ├── home/
│   │   │   ├── Hero.tsx
│   │   │   ├── FeaturedListings.tsx
│   │   │   ├── HowItWorks.tsx
│   │   │   ├── PopularCategories.tsx
│   │   │   ├── WhyChoose.tsx
│   │   │   ├── Testimonials.tsx
│   │   │   └── CTA.tsx
│   │   ├── listing/
│   │   │   ├── ListingCard.tsx
│   │   │   ├── ListingCardSkeleton.tsx
│   │   │   ├── ListingGrid.tsx
│   │   │   ├── ListingFilters.tsx
│   │   │   ├── SortSelect.tsx
│   │   │   ├── Pagination.tsx
│   │   │   ├── ImageGallery.tsx
│   │   │   └── ConditionBadge.tsx
│   │   ├── auth/
│   │   │   ├── LoginForm.tsx
│   │   │   └── RegisterForm.tsx
│   │   ├── checkout/
│   │   │   ├── ShippingForm.tsx
│   │   │   └── PaymentButton.tsx
│   │   ├── dashboard/
│   │   │   ├── DashboardShell.tsx
│   │   │   ├── Sidebar.tsx
│   │   │   ├── Header.tsx
│   │   │   ├── NotificationBell.tsx
│   │   │   ├── StatCard.tsx
│   │   │   ├── Charts.tsx
│   │   │   ├── DataTable.tsx
│   │   │   ├── OrderList.tsx
│   │   │   ├── OrderTimeline.tsx
│   │   │   ├── ReviewForm.tsx
│   │   │   ├── ListingForm.tsx
│   │   │   ├── ProfileForm.tsx
│   │   │   └── SellerApplicationForm.tsx
│   │   ├── ai-assistant/                 # Separate from chat (Challenge 1)
│   │   │   ├── ChatWidget.tsx
│   │   │   ├── ChatMessages.tsx
│   │   │   ├── MessageInput.tsx
│   │   │   └── LoadingIndicator.tsx
│   │   └── shared/
│   │       ├── EmptyState.tsx
│   │       ├── ErrorState.tsx
│   │       ├── ConfirmDialog.tsx
│   │       ├── StatusBadge.tsx
│   │       ├── Toast.tsx
│   │       └── Skeleton.tsx
│   ├── lib/
│   │   ├── api.ts                        # API client (fetches to /api/*, attaches JWT)
│   │   ├── auth-client.ts                # BetterAuth client config
│   │   ├── session.ts                    # Server-side session helpers (getSession, getUser)
│   │   ├── validations.ts                # Zod schemas (shared with server types)
│   │   ├── constants.ts                  # App constants (roles, statuses, etc.)
│   │   └── utils.ts                      # cn(), formatCurrency, etc.
│   ├── hooks/
│   │   ├── useAuth.ts
│   │   ├── useListings.ts
│   │   ├── useCategories.ts
│   │   └── useDashboard.ts
│   ├── types/
│   │   ├── index.ts                      # Shared TypeScript interfaces
│   │   ├── api.ts                        # API request/response types
│   │   └── models.ts                     # Domain models (Listing, Order, User, etc.)
│   └── styles/
│       └── globals.css                   # Tailwind imports + custom styles
├── .env.example
├── .env.local                            # Local overrides (gitignored)
├── .gitignore
├── AGENTS.md
├── README.md
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── postcss.config.js
├── components.json                       # ShadCN config
├── next.config.ts                        # Rewrites /api/* → Express server
└── eslint.config.js
```

### Key Directories Explained

| Directory | Purpose |
|-----------|---------|
| `src/app/` | Next.js App Router pages and layouts |
| `src/app/(site)/` | Public pages with shared Navbar/Footer layout |
| `src/app/(auth)/` | Auth pages (login/register) without Navbar/Footer |
| `src/app/dashboard/` | Role-based dashboards with server-side session checks |
| `src/components/ui/` | ShadCN UI primitive components |
| `src/components/site/` | Site-wide components (Navbar, Footer, Search, UserMenu) |
| `src/components/home/` | Homepage-specific sections |
| `src/components/listing/` | Listing display components (cards, grid, filters) |
| `src/components/auth/` | Login/Register forms |
| `src/components/checkout/` | Shipping form, payment button |
| `src/components/dashboard/` | Dashboard layout + reusable components |
| `src/components/ai-assistant/` | AI shopping assistant UI (Challenge 1) |
| `src/components/shared/` | Reusable UI primitives (EmptyState, Toast, etc.) |
| `src/lib/` | API client, auth client, session helpers, validations |
| `src/hooks/` | Custom React hooks for data fetching |
| `src/types/` | TypeScript interfaces (models, API types) |

---

## Shared Conventions

### Naming Conventions

| Type | Convention | Example |
|------|------------|---------|
| Files | kebab-case | `user.service.ts`, `listing-card.tsx` |
| Components | PascalCase | `ListingCard.tsx`, `DashboardShell.tsx` |
| Functions/Variables | camelCase | `getUser`, `listingId` |
| Types/Interfaces | PascalCase | `User`, `ListingResponse` |
| Constants | UPPER_SNAKE_CASE | `MAX_FILE_SIZE`, `ROLES` |
| Environment Variables | UPPER_SNAKE_CASE | `MONGODB_URI`, `JWT_SECRET` |

### Module File Suffixes

| Suffix | Purpose |
|--------|---------|
| `.routes.ts` | Express router definitions |
| `.controller.ts` | HTTP request/response handling |
| `.service.ts` | Business logic, orchestration |
| `.repository.ts` | Database operations only |
| `.model.ts` | TypeScript interfaces, DB document types |
| `.validation.ts` | Zod schemas for request validation |

### Import Path Aliases

**Server (tsconfig.json):**
```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "@config/*": ["src/config/*"],
      "@lib/*": ["src/lib/*"],
      "@middleware/*": ["src/middleware/*"],
      "@modules/*": ["src/modules/*"],
      "@infrastructure/*": ["src/infrastructure/*"]
    }
  }
}
```

**Client (tsconfig.json):**
```json
{
  "compilerOptions": {
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "@components/*": ["src/components/*"],
      "@lib/*": ["src/lib/*"],
      "@hooks/*": ["src/hooks/*"],
      "@types/*": ["src/types/*"]
    }
  }
}
```

---

## Route Group Structure (Client)

```
app/
├── (site)/           # Public marketing + marketplace pages
│   ├── layout.tsx    # Navbar + Footer wrapper
│   ├── page.tsx      # Home
│   ├── listings/     # Browse & details
│   ├── categories/   # Category browsing
│   ├── about/
│   ├── contact/
│   ├── terms/
│   ├── become-seller/
│   ├── checkout/
│   ├── payment/
│   └── unauthorized/
├── (auth)/           # Authentication pages
│   ├── layout.tsx    # Minimal layout (no navbar)
│   ├── login/
│   └── register/
└── dashboard/        # Protected dashboards
    ├── layout.tsx    # Server session check + role redirect
    ├── page.tsx      # Redirect to role dashboard
    ├── user/         # Buyer + pending/rejected sellers
    ├── seller/       # Approved sellers only
    └── admin/        # Admins only
```

### Route Access Matrix

| Route | Public | Buyer (user) | Pending Seller | Approved Seller | Admin |
|-------|--------|--------------|----------------|-----------------|-------|
| `/` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/listings*` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/categories*` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/checkout/*` | ❌ | ✅ | ✅ | ✅ | ❌ |
| `/payment/*` | ✅ | ✅ | ✅ | ✅ | ✅ |
| `/login`, `/register` | ✅ | ❌ | ❌ | ❌ | ❌ |
| `/dashboard/user/*` | ❌ | ✅ | ✅ | ✅* | ❌ |
| `/dashboard/seller/*` | ❌ | ❌ | Status page | ✅ | ❌ |
| `/dashboard/admin/*` | ❌ | ❌ | ❌ | ❌ | ✅ |

*Approved sellers can access buyer dashboard for purchase features

---

## File Responsibility Matrix

### Server Module Files

| File | Responsibility | Example |
|------|----------------|---------|
| `*.routes.ts` | Define endpoints, attach middleware, mount router | `router.get('/', requireAuth, controller.list)` |
| `*.controller.ts` | Parse request, call service, format HTTP response | `const data = await service.list(query); return res.json({ success: true, data })` |
| `*.service.ts` | Business logic, transactions, cross-repo calls, events | `await db.transaction(async s => { await repo.create(data, s); await notification.create(...) })` |
| `*.repository.ts` | Pure DB operations (find, insert, update, delete, aggregate) | `return collection.find({ status: 'active' }).toArray()` |
| `*.model.ts` | TypeScript interfaces matching DB documents | `interface Listing { _id: ObjectId; title: string; ... }` |
| `*.validation.ts` | Zod schemas for body/query/params | `export const createListingSchema = z.object({ title: z.string().min(3)... })` |

### Client Component Files

| File | Responsibility |
|------|----------------|
| `page.tsx` | Route page component (server or client) |
| `layout.tsx` | Route segment layout (server or client) |
| `*.tsx` (components) | Reusable UI components |
| `*.ts` (lib/hooks) | Business logic, data fetching, utilities |

---

## Documentation File Map

### Server (`bechedaw-server/docs/`)

```
docs/
├── README.md                      # Index
├── requirements.md                # Source of truth
├── 00-project-overview.md         # Project intro
├── 01-requirements-traceability.md # Req → impl mapping
├── 02-architecture.md             # System architecture
├── 03-folder-structure.md         # This file
├── 04-database.md                 # Collections, schemas, indexes
├── 05-authentication-rbac.md      # Auth + RBAC details
├── 06-domain-workflows.md         # State machines, workflows
├── 07-integrations.md             # External services
├── 08-security.md                 # Security measures
├── 09-testing.md                  # Test strategy
├── 10-deployment.md               # Deployment guide
├── 11-implementation-roadmap.md   # Phased plan
├── api/openapi.yaml               # API contract
└── decisions/                     # ADRs
```

### Client (`bechedaw-client/docs/`)

```
docs/
├── README.md                      # Index
├── 01-frontend-architecture.md    # Next.js architecture
├── 02-folder-structure.md         # This file (client view)
├── 03-routes-navigation.md        # Route details
├── 04-components.md               # Component catalog
├── 05-design-system.md            # Design tokens, theme
├── 06-auth-session-api-integration.md # Auth + API client
├── 07-testing.md                  # Client test strategy
└── 08-deployment.md               # Client deployment
```

---

## Related Documents

- [Project Overview](00-project-overview.md)
- [Architecture](02-architecture.md)
- [Database Design](04-database.md)
- [Authentication & RBAC](05-authentication-rbac.md)
- [Domain Workflows](06-domain-workflows.md)