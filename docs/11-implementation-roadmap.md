# Bechedaw.com - Implementation Roadmap

## Purpose

Defines the phased implementation plan with dependencies, goals, deliverables, acceptance criteria, and commit strategy for both client and server repositories.

---

## Phase Overview

| Phase | Name | Duration | Dependencies | Status |
|-------|------|----------|--------------|--------|
| 0 | Foundation | 2-3 days | None | Planned |
| 1 | Auth & Users | 3-4 days | Phase 0 | Planned |
| 2 | Seller Applications | 2-3 days | Phase 1 | Planned |
| 3 | Categories | 1-2 days | Phase 0 | Planned |
| 4 | Listings & Wishlist | 4-5 days | Phases 1,2,3 | Planned |
| 5 | Orders & Payments | 5-7 days | Phases 1,4 | Planned |
| 6 | Reviews | 2-3 days | Phases 1,5 | Planned |
| 7 | Notifications | 2-3 days | Phases 2,5,6 | Planned |
| 8 | Analytics | 3-4 days | Phases 1,4,5,6 | Planned |
| 9 | Upload | 2-3 days | Phase 1 | Planned |
| 10 | AI Assistant | 3-4 days | Phases 1,4 | Planned |
| 11 | Client: Auth & Layout | 3-4 days | Phase 1 | Planned |
| 12 | Client: Public Pages | 4-5 days | Phases 3,4,5 | Planned |
| 13 | Client: Dashboards | 5-7 days | Phases 1-10 | Planned |
| 14 | Client: AI Assistant UI | 2-3 days | Phase 10 | Planned |
| 15 | Testing & Hardening | 4-5 days | All phases | Planned |
| 16 | Deployment | 2-3 days | Phase 15 | Planned |

**Total Estimated: 50-65 days**

> **Note**: All phases are marked as "Planned". During implementation, status will be updated to "In Progress" and then "Complete". Commit counts below are **planned targets**, not actual Git commits.

---

## Phase 0: Foundation

### Goals
- Initialize both repositories with proper tooling
- Set up TypeScript, ESLint, Prettier, Husky
- Configure MongoDB connection with Replica Set
- Implement environment validation with Zod
- Set up BetterAuth core configuration

### Server Deliverables
- `package.json` with all dependencies
- `tsconfig.json` with path aliases
- `eslint.config.js`, `prettier.config.js`
- `.env.example` with all required variables
- `src/config/env.ts` - Zod schema validation
- `src/config/db.ts` - MongoDB connection pool singleton
- `src/lib/auth.ts` - BetterAuth setup (MongoDB adapter + JWT plugin)
- `src/lib/jwks.ts` - JWKS client for Express
- `src/types/express.d.ts` - Request extensions
- `docker-compose.yml` - MongoDB Replica Set
- `jest.config.ts` - Test configuration

### Client Deliverables
- `package.json` with all dependencies
- `tsconfig.json` with path aliases
- `eslint.config.js`, `prettier.config.js`
- `.env.example` with client variables
- `next.config.ts` - Rewrites `/api/*` to server
- `tailwind.config.ts`, `postcss.config.js`
- `components.json` - ShadCN UI config
- `src/lib/auth-client.ts` - BetterAuth client
- `src/lib/api.ts` - API client with JWT transport
- `src/lib/session.ts` - Server-side session helpers

### Acceptance Criteria
- [ ] Both repos initialize without errors
- [ ] TypeScript compiles strict mode
- [ ] ESLint + Prettier pass
- [ ] MongoDB Replica Set starts with `docker-compose up`
- [ ] BetterAuth config loads without errors
- [ ] Environment validation rejects invalid configs
- [ ] Health check endpoint returns 200

### Commit Strategy
```
Server: 3-4 commits
- feat: initialize project structure and tooling
- feat: add MongoDB connection and BetterAuth config
- feat: add environment validation and JWKS
- chore: add docker-compose for MongoDB Replica Set

Client: 3-4 commits
- feat: initialize Next.js project with tooling
- feat: add BetterAuth client and API client
- feat: configure Next.js rewrites and Tailwind
- chore: add ShadCN UI configuration
```

---

## Phase 1: Auth & Users

### Goals
- Implement complete authentication flows
- User profile management
- Wishlist functionality
- Admin user management
- RBAC middleware

### Server Deliverables
- `src/modules/user/` - Full module (routes, controller, service, repository, model, validation)
- `src/middleware/require-auth.ts` - JWT verification via JWKS
- `src/middleware/require-role.ts` - Role guards
- `src/middleware/require-approved-seller.ts` - Seller status guard
- `src/middleware/validate.ts` - Zod validation middleware
- `src/middleware/rate-limit.ts` - Rate limiting tiers
- `src/middleware/error-handler.ts` - Centralized error handling
- `src/scripts/seed-admin.ts` - Idempotent admin creation
- BetterAuth hooks for auto-creating seller applications

### Client Deliverables
- `src/app/(auth)/login/page.tsx` - Login form
- `src/app/(auth)/register/page.tsx` - Register with role selection
- `src/components/auth/LoginForm.tsx`, `RegisterForm.tsx`
- `src/components/site/UserMenu.tsx` - Dropdown with dashboard links
- `src/hooks/useAuth.ts` - Auth state hook

### Acceptance Criteria
- [ ] Register as Buy → role=user, immediate access
- [ ] Register as Sell → role=seller, sellerStatus=pending, auto-creates application
- [ ] Login/Logout works with session persistence
- [ ] Google OAuth works (optional)
- [ ] JWT verified on Express via JWKS
- [ ] Role middleware blocks unauthorized access
- [ ] Pending sellers blocked from seller endpoints
- [ ] User profile CRUD works
- [ ] Wishlist add/remove works
- [ ] Admin can list/ban/promote users
- [ ] Route refresh works (no redirect to login)

### Commit Strategy
```
Server: 4-5 commits
- feat(user): add user module with profile and wishlist
- feat(auth): add RBAC middleware (requireAuth, requireRole, requireApprovedSeller)
- feat(auth): add validation, rate limiting, error handling
- feat(auth): add admin user management endpoints
- feat(seed): add idempotent admin seed script

Client: 3-4 commits
- feat(auth): add login and register pages with forms
- feat(auth): add UserMenu component with role-based links
- feat(auth): add useAuth hook and session persistence
- feat(auth): integrate BetterAuth client for social login
```

---

## Phase 2: Seller Applications

### Goals
- Seller upgrade flow for existing users
- Admin review/approve/reject applications
- Status transitions and notifications

### Server Deliverables
- `src/modules/seller-application/` - Full module
- Admin endpoints: list, approve, reject
- User endpoints: submit, get own status
- Status transition logic (user role + sellerStatus updates)
- Notifications on approve/reject

### Client Deliverables
- `src/app/(site)/become-seller/page.tsx` - Public info page
- `src/app/dashboard/user/become-seller/page.tsx` - Application form + status
- `src/components/dashboard/SellerApplicationForm.tsx`
- Admin seller management pages

### Acceptance Criteria
- [ ] Existing user can submit application with business details + NID
- [ ] Admin can list applications with filters
- [ ] Admin approve → user becomes seller, status=approved
- [ ] Admin reject (registration) → user stays seller, status=rejected
- [ ] Admin reject (upgrade) → user stays user, status=null
- [ ] Notifications sent on status change
- [ ] Pending sellers see status page on `/dashboard/seller`

### Commit Strategy
```
Server: 2-3 commits
- feat(seller-application): add application module with CRUD
- feat(seller-application): add admin review endpoints and status transitions
- feat(seller-application): add notifications on approve/reject

Client: 2-3 commits
- feat(seller): add become-seller page with form and status display
- feat(seller): add admin seller management UI
- feat(seller): add pending seller status page
```

---

## Phase 3: Categories

### Goals
- Category CRUD for admin
- Public category listing
- Prevent deletion with listings

### Server Deliverables
- `src/modules/category/` - Full module
- Public: GET /categories, GET /categories/:id
- Admin: POST, PATCH, DELETE /categories
- Deletion validation (check listings)

### Client Deliverables
- `src/app/(site)/categories/page.tsx` - All categories
- `src/app/(site)/categories/[id]/page.tsx` - Category listings
- `src/components/home/PopularCategories.tsx` - Homepage section
- Admin category management UI

### Acceptance Criteria
- [ ] Admin can create/update/delete categories
- [ ] Deletion fails if listings exist
- [ ] Public category list works
- [ ] Category listings page works
- [ ] Homepage popular categories section works

### Commit Strategy
```
Server: 1-2 commits
- feat(category): add category module with CRUD and deletion protection

Client: 2 commits
- feat(category): add public category pages and homepage section
- feat(category): add admin category management UI
```

---

## Phase 4: Listings & Wishlist

### Goals
- Complete listing lifecycle (create, read, update, delete)
- Search, filter, sort, pagination (Challenge 2)
- Admin moderation (approve, reject, feature)
- Seller listing management
- Wishlist functionality (add, remove, view)

### Server Deliverables
- `src/modules/listing/` - Full module
- Public: search, featured, details
- Seller: create (pending), list own, edit (active→pending), soft delete
- Admin: list all, approve/reject/feature, hard delete
- Text search index, query indexes
- `src/modules/wishlist/` - Wishlist module
- Wishlist CRUD: add, remove, list user's wishlist

### Client Deliverables
- `src/app/(site)/listings/page.tsx` - Browse with filters
- `src/app/(site)/listings/[id]/page.tsx` - Details page
- `src/components/listing/` - Card, Grid, Filters, Sort, Pagination, ImageGallery
- `src/app/dashboard/seller/listings/` - Seller listing management
- `src/app/dashboard/admin/listings/` - Admin moderation
- `src/components/dashboard/ListingForm.tsx` - Create/Edit form
- `src/app/dashboard/user/wishlist/page.tsx` - User wishlist page
- `src/app/dashboard/seller/wishlist/page.tsx` - Seller wishlist page (reusing buyer component)
- `src/components/listing/WishlistButton.tsx` - Add/remove from wishlist

### Acceptance Criteria
- [ ] Seller creates listing → status=pending
- [ ] Admin approve → status=active (public)
- [ ] Admin reject → status=rejected with reason
- [ ] Admin feature toggle works
- [ ] Edit active listing → status=pending
- [ ] Search: title, description, category, price range, condition, location
- [ ] Sort: price low/high, newest, popularity
- [ ] Pagination works (≥2 pages)
- [ ] All operations server-side (MongoDB queries)
- [ ] Soft delete preserves order history
- [ ] Seller cannot edit sold listings
- [ ] User can add/remove listings from wishlist
- [ ] Wishlist displays on `/dashboard/user/wishlist` and `/dashboard/seller/wishlist`
- [ ] Wishlist count shown in user dashboard overview

### Commit Strategy
```
Server: 5-6 commits
- feat(listing): add listing module with CRUD and search
- feat(listing): add admin moderation endpoints
- feat(listing): add seller listing management
- feat(listing): add search indexes and query optimization
- feat(listing): add featured listings endpoint
- feat(wishlist): add wishlist module with CRUD

Client: 6-7 commits
- feat(listing): add browse page with filters, sort, pagination
- feat(listing): add listing details page with image gallery
- feat(listing): add seller listing management (create, edit, delete)
- feat(listing): add admin listing moderation UI
- feat(listing): add ListingCard, Grid, Filters components
- feat(listing): integrate featured listings on homepage
- feat(wishlist): add wishlist page and wishlist button component
```

---

## Phase 5: Orders & Payments

### Goals
- Order creation with atomic reservation
- SSLCommerz integration (init, callbacks, IPN, validation)
- Payment lifecycle with idempotent processing
- Reservation expiry worker
- Order status transitions

### Server Deliverables
- `src/modules/order/` - Full module
- `src/modules/payment/` - Full module
- `src/infrastructure/sslcommerz/` - Client, validation, types
- Background worker for reservation expiry
- MongoDB transactions for atomic operations

### Client Deliverables
- `src/app/(site)/checkout/[listingId]/page.tsx` - Shipping form + payment init
- `src/app/(site)/payment/success|fail|cancel/page.tsx` - Result pages
- `src/components/checkout/ShippingForm.tsx`, `PaymentButton.tsx`
- `src/app/dashboard/user/orders/` - Buyer order management
- `src/app/dashboard/seller/sales/` - Seller order management
- `src/app/dashboard/*/payments/` - Payment history

### Acceptance Criteria
- [ ] Order created with atomic listing reservation (transaction)
- [ ] Payment init calls SSLCommerz, returns redirect URL
- [ ] Success/fail/cancel callbacks handled
- [ ] IPN handled (server-to-server)
- [ ] Server-side validation with SSLCommerz API
- [ ] Idempotent callback processing
- [ ] Duplicate payment prevention (unique index + logic)
- [ ] Reservation expiry worker releases unpaid reservations
- [ ] Order status: pending → confirmed → shipped → delivered
- [ ] Buyer can cancel only pending orders
- [ ] Seller marks shipped, buyer marks delivered
- [ ] Only buyer can mark delivered
- [ ] Payment history in all dashboards

### Commit Strategy
```
Server: 6-8 commits
- feat(order): add order module with atomic reservation
- feat(payment): add SSLCommerz client and payment initiation
- feat(payment): add browser callbacks (success/fail/cancel)
- feat(payment): add IPN handler and server-side validation
- feat(payment): add idempotent processing and duplicate prevention
- feat(order): add order status transitions (ship, deliver, cancel)
- feat(worker): add reservation expiry background worker
- feat(order): add admin refund endpoint

Client: 5-6 commits
- feat(checkout): add shipping form and payment initiation
- feat(payment): add payment result pages (success/fail/cancel)
- feat(orders): add buyer order management (list, details, cancel, deliver)
- feat(orders): add seller sales management (list, ship, deliver)
- feat(payments): add payment history pages for all roles
- feat(checkout): integrate SSLCommerz redirect flow
```

---

## Phase 6: Reviews

### Goals
- Review creation for delivered orders
- Public seller reviews and testimonials
- Admin moderation

### Server Deliverables
- `src/modules/review/` - Full module
- Public: GET /reviews/seller/:id, GET /reviews/testimonials
- Buyer: POST /reviews (delivered only, unique per order)
- Buyer: GET /reviews/mine
- Admin: GET /reviews, DELETE /reviews/:id

### Client Deliverables
- `src/app/dashboard/user/orders/[id]/page.tsx` - Leave review action
- `src/app/dashboard/user/reviews/page.tsx` - My reviews
- `src/components/dashboard/ReviewForm.tsx`
- `src/components/home/Testimonials.tsx` - Homepage
- Admin review moderation UI

### Acceptance Criteria
- [ ] Only buyer of delivered order can review
- [ ] One review per order (unique constraint)
- [ ] Rating 1-5 + optional comment
- [ ] Public seller reviews page works
- [ ] Homepage testimonials display
- [ ] Admin can delete abusive reviews

### Commit Strategy
```
Server: 2 commits
- feat(review): add review module with creation and retrieval
- feat(review): add admin moderation and testimonials endpoint

Client: 3 commits
- feat(review): add review form and my reviews page
- feat(review): add homepage testimonials component
- feat(review): add admin review moderation UI
```

---

## Phase 7: Notifications

### Goals
- Notification system for all key events
- List, mark read, mark all read

### Server Deliverables
- `src/modules/notification/` - Full module
- Event-driven creation from other modules
- GET /notifications (pagination, unread filter)
- PATCH /notifications/:id/read, PATCH /notifications/read-all

### Client Deliverables
- `src/components/dashboard/NotificationBell.tsx` - Header bell with dropdown
- `src/hooks/useNotifications.ts` - Polling hook (30s interval)
- Toast notifications for actions

### Acceptance Criteria
- [ ] Notifications created for: listing moderated, seller app status, order placed, payment success, order shipped/delivered, review received
- [ ] Notification bell shows unread count
- [ ] Mark individual/all as read works
- [ ] Toast notifications for success/error actions

### Commit Strategy
```
Server: 2 commits
- feat(notification): add notification module and event integration
- feat(notification): add read endpoints and pagination

Client: 2-3 commits
- feat(notification): add NotificationBell component with dropdown
- feat(notification): add polling hook and toast notifications
- feat(notification): integrate notification triggers in dashboard
```

---

## Phase 8: Analytics

### Goals
- Aggregation pipelines for all three dashboards
- Role-specific statistics endpoints

### Server Deliverables
- `src/modules/analytics/` - Full module
- `src/modules/analytics/pipelines/user.pipeline.ts`
- `src/modules/analytics/pipelines/seller.pipeline.ts`
- `src/modules/analytics/pipelines/admin.pipeline.ts`
- GET /stats/user, /stats/seller, /stats/admin

### Client Deliverables
- `src/components/dashboard/Charts.tsx` - Chart components
- `src/components/dashboard/StatCard.tsx` - Metric cards
- Dashboard overview pages for all roles

### Acceptance Criteria
- [ ] User dashboard: orders count, spending, wishlist, recent orders/reviews
- [ ] Seller dashboard: listings stats, sales, revenue, pending shipments
- [ ] Admin dashboard: platform stats, trends, seller applications
- [ ] Monthly trends for revenue, listings, orders
- [ ] All calculations via MongoDB aggregation pipelines
- [ ] Charts render correctly

### Commit Strategy
```
Server: 3-4 commits
- feat(analytics): add analytics module with user pipeline
- feat(analytics): add seller pipeline with revenue trends
- feat(analytics): add admin pipeline with platform stats
- feat(analytics): add endpoints for all three dashboards

Client: 3-4 commits
- feat(analytics): add StatCard and Charts components
- feat(analytics): add user dashboard overview
- feat(analytics): add seller dashboard overview
- feat(analytics): add admin dashboard overview
```

---

## Phase 9: Upload

### Goals
- Public image upload to ImgBB
- Private document upload to S3/local
- Admin-only document access

### Server Deliverables
- `src/modules/upload/` - Full module
- `src/infrastructure/imgbb/client.ts`
- `src/infrastructure/storage/private.ts` (S3 + local)
- POST /uploads/image → ImgBB
- POST /uploads/document → Private storage
- GET /uploads/document/:key (admin only, signed URL)

### Client Deliverables
- Image upload in ListingForm, ProfileForm
- Document upload in SellerApplicationForm
- Admin document viewer

### Acceptance Criteria
- [ ] Listing images upload to ImgBB, return public URLs
- [ ] NID documents upload to private storage (S3/local)
- [ ] Admin can view documents via signed URLs (5 min expiry)
- [ ] Documents never exposed publicly
- [ ] File validation (type, size)

### Commit Strategy
```
Server: 3 commits
- feat(upload): add ImgBB client and image upload endpoint
- feat(upload): add private storage (S3/local) for documents
- feat(upload): add admin document access with signed URLs

Client: 2 commits
- feat(upload): integrate image upload in forms
- feat(upload): integrate document upload in seller application
```

---

## Phase 10: AI Assistant

### Goals
- Gemini integration for shopping assistance
- Listing search for context
- FAQ knowledge base

### Server Deliverables
- `src/modules/ai-assistant/` - Full module
- `src/infrastructure/gemini/client.ts`, `prompts.ts`
- POST /ai-assistant/chat endpoint
- Listing search for AI context

### Client Deliverables
- `src/components/ai-assistant/` - ChatWidget, Messages, Input, Loading
- Floating chat button on all pages
- Integration with dashboard pages

### Acceptance Criteria
- [ ] Chat UI opens/closes
- [ ] User messages sent to backend
- [ ] AI responds with real listing recommendations
- [ ] AI suggests categories
- [ ] AI answers FAQs (buying, selling, payments, reviews)
- [ ] No hallucinated listings/prices
- [ ] Loading indicators
- [ ] Error handling
- [ ] Rate limiting (20/min)

### Commit Strategy
```
Server: 3 commits
- feat(ai): add Gemini client and system prompts
- feat(ai): add AI assistant module with chat endpoint
- feat(ai): add listing search for AI context

Client: 3 commits
- feat(ai): add AI Assistant chat UI components
- feat(ai): add floating chat widget on all pages
- feat(ai): integrate with backend chat endpoint
```

---

## Phase 11: Client - Auth & Layout

### Goals
- Complete Next.js layout structure
- Route groups: (site), (auth), dashboard/
- Server-side session checks in dashboard layout
- Navbar, Footer, responsive design

### Client Deliverables
- `src/app/layout.tsx` - Root layout with providers
- `src/app/(site)/layout.tsx` - Navbar + Footer
- `src/app/(auth)/layout.tsx` - Minimal auth layout
- `src/app/dashboard/layout.tsx` - Server session check + role redirect
- `src/components/site/` - Navbar, Footer, Logo, SearchBar, MobileMenu, UserMenu
- `src/app/globals.css` - Tailwind + custom styles
- `src/app/loading.tsx`, `error.tsx`, `not-found.tsx`, `global-error.tsx`

### Acceptance Criteria
- [ ] Navbar shows logo, nav links, search, login/register
- [ ] After login: user menu with role-specific dashboard link
- [ ] Responsive hamburger menu works
- [ ] Footer with all required sections (X logo, newsletter UI)
- [ ] Dashboard layout checks session server-side
- [ ] Role redirect works: admin→admin, seller→seller, user→user
- [ ] Pending sellers redirected to user dashboard
- [ ] Route refresh never redirects to login

### Commit Strategy
```
Client: 5-6 commits
- feat(layout): add root layout with providers and globals
- feat(layout): add (site) layout with Navbar and Footer
- feat(layout): add (auth) layout for login/register
- feat(layout): add dashboard layout with server session check
- feat(ui): add Navbar, Footer, SearchBar, MobileMenu, UserMenu
- feat(ui): add loading, error, not-found pages
```

---

## Phase 12: Client - Public Pages

### Goals
- All public marketing and marketplace pages
- Homepage with all required sections
- Listings browse, details, categories

### Client Deliverables
- `src/app/(site)/page.tsx` - Homepage (Hero, Featured, HowItWorks, Categories, WhyChoose, Testimonials, CTA)
- `src/app/(site)/listings/page.tsx` - Browse with filters
- `src/app/(site)/listings/[id]/page.tsx` - Details
- `src/app/(site)/categories/page.tsx` - All categories
- `src/app/(site)/categories/[id]/page.tsx` - Category listings
- `src/app/(site)/about/page.tsx`, `contact/page.tsx`, `terms/page.tsx`
- `src/app/(site)/become-seller/page.tsx` - Info page
- `src/app/(site)/checkout/[listingId]/page.tsx` - Shipping + payment
- `src/app/(site)/payment/success|fail|cancel/page.tsx`
- `src/app/(site)/unauthorized/page.tsx`

### Acceptance Criteria
- [ ] Homepage: Hero, Featured Listings, HowItWorks, Popular Categories, WhyChoose, Testimonials, CTA
- [ ] Animations with Motion
- [ ] Featured listings load dynamically with skeletons
- [ ] Browse listings: search, filter, sort, pagination
- [ ] Listing details: images, info, condition badge, buy now
- [ ] Categories browse and filter
- [ ] Checkout: shipping form → SSLCommerz redirect
- [ ] Payment result pages handle callbacks
- [ ] Unauthorized page for 403

### Commit Strategy
```
Client: 7-8 commits
- feat(pages): add homepage with all sections and animations
- feat(pages): add listings browse page with filters/sort/pagination
- feat(pages): add listing details page with image gallery
- feat(pages): add categories pages
- feat(pages): add about, contact, terms, become-seller pages
- feat(pages): add checkout page with shipping form
- feat(pages): add payment result pages
- feat(pages): add unauthorized page
```

---

## Phase 13: Client - Dashboards

### Goals
- Three complete role-based dashboards
- All required pages per requirements

### Client Deliverables

**User Dashboard (`/dashboard/user/`)**:
- Overview, Orders, Order Details, Wishlist, Reviews, Payments, Become Seller, Profile

**Seller Dashboard (`/dashboard/seller/`)**:
- Overview, Listings, Create/Edit Listing, Sales, Purchases, Wishlist, Payments, Profile
- Pending/rejected status page

**Admin Dashboard (`/dashboard/admin/`)**:
- Overview, Users, User Details, Sellers, Seller Details, Listings, Categories, Orders, Order Details, Transactions, Reviews, Analytics

### Acceptance Criteria
- [ ] All required pages exist and accessible
- [ ] Role-based access enforced (server + client)
- [ ] Pending sellers see status page on `/dashboard/seller`
- [ ] Seller purchases reuse buyer components
- [ ] Dashboard tables responsive on mobile
- [ ] Charts and stat cards display data
- [ ] Empty/loading/error states everywhere
- [ ] Confirmation dialogs for delete/cancel

### Commit Strategy
```
Client: 10-12 commits
- feat(dashboard): add DashboardShell, Sidebar, Header components
- feat(dashboard): add user dashboard (overview, orders, details, wishlist, reviews, payments, become-seller, profile)
- feat(dashboard): add seller dashboard (overview, listings, create/edit, sales, purchases, wishlist, payments, profile)
- feat(dashboard): add seller pending/rejected status page
- feat(dashboard): add admin dashboard (overview, users, sellers, listings, categories, orders, transactions, reviews, analytics)
- feat(dashboard): add reusable components (DataTable, OrderList, OrderTimeline, ReviewForm, ListingForm, ProfileForm)
- feat(dashboard): add responsive behavior and mobile tables
- feat(dashboard): add empty/loading/error states and confirmation dialogs
```

---

## Phase 14: Client - AI Assistant UI

### Goals
- Polish AI Assistant UI
- Integrate with all pages

### Client Deliverables
- Refined `src/components/ai-assistant/` components
- Floating widget on all pages
- Loading states, error handling

### Acceptance Criteria
- [ ] Chat widget accessible from all pages
- [ ] Conversation history persists session
- [ ] Loading indicators during AI response
- [ ] Error messages for API failures
- [ ] Suggested listings displayed in chat

### Commit Strategy
```
Client: 2 commits
- feat(ai): polish AI Assistant UI and UX
- feat(ai): integrate floating widget globally
```

---

## Phase 15: Testing & Hardening

### Goals
- Write all required tests
- Production hardening
- Security audit

### Deliverables

**Server Tests**:
- Unit tests for all services (90%+ coverage)
- Integration tests for critical flows
- `tests/unit/`, `tests/integration/`

**Client Tests**:
- Unit tests for components
- E2E tests for critical flows (Playwright)
- `tests/unit/`, `tests/e2e/`

**Hardening**:
- Helmet CSP for production
- Rate limits strict
- Audit logging
- Error tracking (Sentry)
- Structured logging (pino)
- Health checks

### Acceptance Criteria
- [ ] All unit tests pass
- [ ] All integration tests pass
- [ ] All E2E tests pass
- [ ] Coverage targets met
- [ ] Production security headers present
- [ ] Rate limiting enforced
- [ ] Health check endpoint works
- [ ] Error tracking configured

### Commit Strategy
```
Server: 4-5 commits
- test: add unit tests for all services
- test: add integration tests for critical flows
- feat: add production hardening (Helmet, rate limits, logging)
- feat: add health checks and error tracking
- chore: configure CI/CD test pipeline

Client: 3-4 commits
- test: add unit tests for components
- test: add E2E tests for critical flows (auth, checkout, dashboards)
- feat: add production hardening
- chore: configure CI/CD test pipeline
```

---

## Phase 16: Deployment

### Goals
- Deploy to production
- Verify all functionality
- Document deployment

### Deliverables
- Production server deployed
- Client deployed to Vercel
- DNS configured
- SSL certificates valid
- All verification checks pass

### Acceptance Criteria
- [ ] Live site loads without errors
- [ ] All three roles work in production
- [ ] Payment flow works (SSLCommerz live)
- [ ] Route refresh works
- [ ] No CORS/404/504 errors
- [ ] AI Assistant works
- [ ] Admin seeded and accessible
- [ ] READMEs updated with live URLs and test credentials

### Commit Strategy
```
Server: 2 commits
- chore: production deployment configuration
- docs: update README with live URL and credentials

Client: 2 commits
- chore: production deployment configuration
- docs: update README with live URL and credentials
```

---

## Commit Summary

| Phase | Server Commits | Client Commits | Total |
|-------|----------------|----------------|-------|
| 0 | 4 | 4 | 8 |
| 1 | 5 | 4 | 9 |
| 2 | 3 | 3 | 6 |
| 3 | 2 | 2 | 4 |
| 4 | 5 | 6 | 11 |
| 5 | 8 | 6 | 14 |
| 6 | 2 | 3 | 5 |
| 7 | 2 | 3 | 5 |
| 8 | 4 | 4 | 8 |
| 9 | 3 | 2 | 5 |
| 10 | 3 | 3 | 6 |
| 11 | - | 6 | 6 |
| 12 | - | 8 | 8 |
| 13 | - | 12 | 12 |
| 14 | - | 2 | 2 |
| 15 | 5 | 4 | 9 |
| 16 | 2 | 2 | 4 |
| **Total** | **48** | **70** | **118** |

### Grading Requirements Met
- ✅ **Server**: 48 meaningful commits (>12 required)
- ✅ **Client**: 70 meaningful commits (>20 required)

---

## Risk Mitigation

| Risk | Impact | Mitigation |
|------|--------|------------|
| MongoDB transactions fail | High | Verify Replica Set early (Phase 0) |
| SSLCommerz integration complex | High | Start sandbox testing in Phase 5 |
| BetterAuth JWT issues | Medium | Test JWKS verification in Phase 1 |
| AI hallucination | Medium | Ground responses in real data (Phase 10) |
| Reservation race conditions | High | Integration test in Phase 5 |
| Route refresh breaks | High | Test in Phase 11 |
| Payment duplicate processing | High | Idempotent design + tests (Phase 5) |

---

## Related Documents

- [Project Overview](00-project-overview.md)
- [Architecture](02-architecture.md)
- [Testing](09-testing.md)
- [Deployment](10-deployment.md)