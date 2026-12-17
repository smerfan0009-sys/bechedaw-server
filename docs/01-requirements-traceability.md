# Requirements Traceability Matrix

## Purpose

Maps every mandatory requirement to its frontend route, backend module, API endpoint, and test coverage. Tracks implementation status.

## Legend

| Status | Meaning |
|--------|---------|
| 📋 Planned | Documented but not started |
| 📝 Documented | Architecture/design complete |
| ⚙️ Implemented | Code written |
| ✅ Tested | Tests passing |

---

## Core Requirements (Grading Criteria)

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| 1 | 20 meaningful client commits | N/A | N/A | N/A | Git history | 📋 |
| 2 | 12 meaningful server commits | N/A | N/A | N/A | Git history | 📋 |
| 3 | README with project name, purpose, live URL, features, test credentials, npm packages | N/A | N/A | N/A | Manual review | 📋 |
| 4 | Frontend env vars secured | N/A | N/A | N/A | Manual review | 📋 |
| 5 | Backend env vars secured | N/A | N/A | N/A | Manual review | 📋 |
| 6 | Professional, recruiter-ready design | All pages | N/A | N/A | Visual review | 📋 |
| 7 | Unique visual identity (not generic) | All pages | N/A | N/A | Visual review | 📋 |
| 8 | No similarity to previous projects | N/A | N/A | N/A | Manual review | 📋 |
| 9 | Production deployment working | N/A | N/A | N/A | Deployment test | 📋 |
| 10 | No CORS/404/504 in production | N/A | All | All | Integration test | 📋 |
| 11 | Live link works | N/A | N/A | N/A | Manual test | 📋 |
| 12 | Route refresh works (no redirect to login) | All dashboard routes | Auth middleware | Session check | E2E test | 📋 |
| 13 | Auth/authorization works for all 3 roles | Dashboard routes | RBAC middleware | Protected endpoints | Integration test | 📋 |
| 14 | Payment works in production | Checkout, payment result | Payment module | SSLCommerz callbacks | Integration test | 📋 |

---

## Authentication & Authorization

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| A1 | BetterAuth with MongoDB adapter | /login, /register | auth (BetterAuth) | /api/auth/* | Unit + Integration | 📋 |
| A2 | Register with role selection (Buy/Sell) | /register | auth | POST /api/auth/sign-up/email | Integration | 📋 |
| A3 | Buy registration → role=user, active | /register | auth | POST /api/auth/sign-up/email | Integration | 📋 |
| A4 | Sell registration → role=seller, sellerStatus=pending | /register | auth + seller-application | POST /api/auth/sign-up/email | Integration | 📋 |
| A5 | Email uniqueness validation | /register | auth | POST /api/auth/sign-up/email | Unit | 📋 |
| A6 | Password validation (min 6, upper+lower) | /register | auth | POST /api/auth/sign-up/email | Unit | 📋 |
| A7 | Login with email/password | /login | auth | POST /api/auth/sign-in/email | Integration | 📋 |
| A8 | Google social login (optional) | /login | auth | GET /api/auth/social/google | Integration | 📋 |
| A9 | Session persistence after reload | All protected | auth | GET /api/auth/session | E2E | 📋 |
| A10 | Secure logout | Navbar | auth | POST /api/auth/sign-out | Integration | 📋 |
| A11 | RBAC for Admin/User/Seller | Dashboard routes | middleware/require-role | All protected | Integration | 📋 |
| A12 | JWT verification on Express | N/A | middleware/require-auth | All protected | Unit + Integration | 📋 |
| A13 | Prevent cross-user resource access | N/A | All modules | Ownership checks | Integration | 📋 |
| A14 | Pending sellers blocked from seller APIs | /dashboard/seller/* | middleware/require-approved-seller | Seller endpoints | Integration | 📋 |
| A15 | Become Seller upgrade flow | /dashboard/user/become-seller | seller-application | POST /api/seller-applications | Integration | 📋 |
| A16 | Admin promotion of user to seller | /dashboard/admin/users | user | PATCH /api/users/:id/promote | Integration | 📋 |

---

## Home Page

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| H1 | Hero section with CTAs | / | N/A | N/A | Visual | 📋 |
| H2 | Featured listings (dynamic) | / | listing | GET /api/listings/featured | Integration | 📋 |
| H3 | How it works (4 steps) | / | N/A | N/A | Visual | 📋 |
| H4 | Popular categories | / | category | GET /api/categories | Integration | 📋 |
| H5 | Why Choose Bechedaw section | / | N/A | N/A | Visual | 📋 |
| H6 | Customer testimonials | / | review | GET /api/reviews/testimonials | Integration | 📋 |
| H7 | CTA section | / | N/A | N/A | Visual | 📋 |
| H8 | Animations with Motion | All | N/A | N/A | Visual | 📋 |
| H9 | Smooth scrolling, hover effects | All | N/A | N/A | Visual | 📋 |

---

## Public Pages

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| P1 | Browse Listings page | /listings | listing | GET /api/listings | Integration | 📋 |
| P2 | Listing Details page | /listings/[id] | listing | GET /api/listings/:id | Integration | 📋 |
| P3 | Category page | /categories | category | GET /api/categories | Integration | 📋 |
| P4 | Category listings | /categories/[id] | listing | GET /api/listings?categoryId= | Integration | 📋 |
| P5 | About Us page | /about | N/A | N/A | Visual | 📋 |
| P6 | Contact page | /contact | N/A | N/A | Visual | 📋 |
| P7 | Terms page | /terms | N/A | N/A | Visual | 📋 |
| P8 | Become Seller info page | /become-seller | N/A | N/A | Visual | 📋 |
| P9 | Checkout page | /checkout/[listingId] | order, payment | POST /api/orders, POST /api/payments/init | Integration | 📋 |
| P10 | Payment success page | /payment/success | payment | Callback handling | Integration | 📋 |
| P11 | Payment fail page | /payment/fail | payment | Callback handling | Integration | 📋 |
| P12 | Payment cancel page | /payment/cancel | payment | Callback handling | Integration | 📋 |
| P13 | Unauthorized page | /unauthorized | N/A | N/A | Visual | 📋 |
| P14 | 404 Not Found page | Any invalid | N/A | N/A | Visual | 📋 |

---

## Search, Filtering, Sorting, Pagination (Challenge 2)

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| S1 | Search by title & description | /listings | listing | GET /api/listings?q= | Integration | 📋 |
| S2 | Filter by category | /listings | listing | GET /api/listings?categoryId= | Integration | 📋 |
| S3 | Filter by price range (min/max) | /listings | listing | GET /api/listings?priceMin=&priceMax= | Integration | 📋 |
| S4 | Filter by condition | /listings | listing | GET /api/listings?condition= | Integration | 📋 |
| S5 | Filter by location | /listings | listing | GET /api/listings?location= | Integration | 📋 |
| S6 | Sort by price (low/high) | /listings | listing | GET /api/listings?sort=price_asc|price_desc | Integration | 📋 |
| S7 | Sort by newest | /listings | listing | GET /api/listings?sort=newest | Integration | 📋 |
| S8 | Sort by popularity (views) | /listings | listing | GET /api/listings?sort=popular | Integration | 📋 |
| S9 | Pagination (min 2 pages) | /listings | listing | GET /api/listings?page=&limit= | Integration | 📋 |
| S10 | All operations server-side (MongoDB) | N/A | listing | Query operators | Unit | 📋 |

---

## User (Buyer) Dashboard

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| U1 | Dashboard overview stats | /dashboard/user | analytics | GET /api/stats/user | Integration | 📋 |
| U2 | My Orders list | /dashboard/user/orders | order | GET /api/orders/mine | Integration | 📋 |
| U3 | Order details | /dashboard/user/orders/[id] | order | GET /api/orders/:id | Integration | 📋 |
| U4 | Mark order as delivered | /dashboard/user/orders/[id] | order | PATCH /api/orders/:id/deliver | Integration | 📋 |
| U5 | Leave review for delivered order | /dashboard/user/orders/[id] | review | POST /api/reviews | Integration | 📋 |
| U6 | Download payment receipt | /dashboard/user/orders/[id] | payment | GET /api/payments/mine | Integration | 📋 |
| U7 | My Reviews | /dashboard/user/reviews | review | GET /api/reviews/mine | Integration | 📋 |
| U8 | Prevent duplicate reviews | /dashboard/user/reviews | review | Unique constraint on orderId | Unit | 📋 |
| U9 | Become Seller form + status | /dashboard/user/become-seller | seller-application | POST/GET /api/seller-applications/me | Integration | 📋 |
| U10 | Profile management | /dashboard/user/profile | user | GET/PATCH /api/users/me | Integration | 📋 |
| U11 | Wishlist | /dashboard/user/wishlist | user | GET/POST/DELETE /api/users/me/wishlist/:id | Integration | 📋 |
| U12 | Payment history | /dashboard/user/payments | payment | GET /api/payments/mine | Integration | 📋 |

---

## Seller Dashboard

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| S1 | Dashboard overview stats | /dashboard/seller | analytics | GET /api/stats/seller | Integration | 📋 |
| S2 | My Listings (all statuses) | /dashboard/seller/listings | listing | GET /api/listings/mine | Integration | 📋 |
| S3 | Create Listing | /dashboard/seller/listings/create | listing | POST /api/listings | Integration | 📋 |
| S4 | Edit Listing | /dashboard/seller/listings/[id]/edit | listing | PATCH /api/listings/:id | Integration | 📋 |
| S5 | Delete Listing (soft) | /dashboard/seller/listings | listing | DELETE /api/listings/:id | Integration | 📋 |
| S6 | Preserve history on delete | N/A | listing | deletedAt soft delete | Unit | 📋 |
| S7 | My Sales (orders received) | /dashboard/seller/sales | order | GET /api/orders/sales | Integration | 📋 |
| S8 | Mark order as shipped | /dashboard/seller/sales | order | PATCH /api/orders/:id/ship | Integration | 📋 |
| S9 | Mark order as delivered (seller) | /dashboard/seller/sales | order | PATCH /api/orders/:id/deliver | Integration | 📋 |
| S10 | My Purchases (buyer view) | /dashboard/seller/purchases | order | GET /api/orders/mine | Integration | 📋 |
| S11 | Purchase details | /dashboard/seller/purchases/[id] | order | GET /api/orders/:id | Integration | 📋 |
| S12 | Wishlist (reuse buyer) | /dashboard/seller/wishlist | user | GET/POST/DELETE /api/users/me/wishlist/:id | Integration | 📋 |
| S13 | Payment history (sales) | /dashboard/seller/payments | payment | GET /api/payments/sales | Integration | 📋 |
| S14 | Profile (business + personal) | /dashboard/seller/profile | user | GET/PATCH /api/users/me | Integration | 📋 |
| S15 | Pending/rejected status page | /dashboard/seller | N/A (layout) | N/A | Visual | 📋 |

---

## Admin Dashboard

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| A1 | Platform analytics overview | /dashboard/admin | analytics | GET /api/stats/admin | Integration | 📋 |
| A2 | Manage Users (list, search, ban, promote) | /dashboard/admin/users | user | GET /api/users, PATCH /ban, PATCH /promote | Integration | 📋 |
| A3 | User details + orders | /dashboard/admin/users/[id] | user | GET /api/users/:id | Integration | 📋 |
| A4 | Manage Sellers (filter by status) | /dashboard/admin/sellers | user + seller-application | GET /api/seller-applications, GET /api/users?role=seller | Integration | 📋 |
| A5 | Approve/reject seller applications | /dashboard/admin/sellers | seller-application | PATCH /api/seller-applications/:id/{approve,reject} | Integration | 📋 |
| A6 | Suspend/ban sellers | /dashboard/admin/sellers | user | PATCH /api/users/:id/suspend | Integration | 📋 |
| A7 | Seller details + listings + sales | /dashboard/admin/sellers/[id] | user, listing, order | GET /api/users/:id, GET /api/listings?sellerId=, GET /api/orders?sellerId= | Integration | 📋 |
| A8 | Manage Listings (moderate, feature) | /dashboard/admin/listings | listing | GET /api/listings/admin, PATCH /approve,reject,feature | Integration | 📋 |
| A9 | Manage Categories (CRUD) | /dashboard/admin/categories | category | POST/PATCH/DELETE /api/categories | Integration | 📋 |
| A10 | Prevent category deletion with listings | N/A | category | Check before delete | Unit | 📋 |
| A11 | Manage Orders (search, filter, refund) | /dashboard/admin/orders | order | GET /api/orders, PATCH /:id/refund | Integration | 📋 |
| A12 | Manage Transactions | /dashboard/admin/transactions | payment | GET /api/payments | Integration | 📋 |
| A13 | Manage Reviews (moderate) | /dashboard/admin/reviews | review | GET /api/reviews, DELETE /:id | Integration | 📋 |

---

## Payment Integration

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| P1 | SSLCommerz integration | /checkout/[id] | payment | POST /api/payments/init | Integration | 📋 |
| P2 | Store transaction info | N/A | payment | payments collection | Unit | 📋 |
| P3 | Unique transaction ID | N/A | payment | transactionId field | Unit | 📋 |
| P4 | Payment statuses (pending,paid,failed,refunded) | N/A | payment | status field | Unit | 📋 |
| P5 | Prevent duplicate payment processing | N/A | payment | Idempotent callbacks | Integration | 📋 |
| P6 | Server-side payment verification | N/A | payment | SSLCommerz validation API | Integration | 📋 |
| P7 | Only update after verification | N/A | payment | Callback handlers | Integration | 📋 |
| P8 | Payment history in all dashboards | /dashboard/*/payments | payment | GET /api/payments/mine|sales|all | Integration | 📋 |
| P9 | Amount from DB, never frontend | N/A | order/payment | Service layer | Unit | 📋 |
| P10 | Prevent payment for invalid orders | N/A | payment | Order status check | Integration | 📋 |
| P11 | Prevent multiple successful payments | N/A | payment | Unique constraint + idempotency | Integration | 📋 |

---

## AI Integration (Challenge 1)

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| AI1 | Bechedaw Assistant chat UI | Floating widget (all pages) | N/A | N/A | Visual | 📋 |
| AI2 | Conversational interface | Chat widget | ai-assistant | POST /api/ai-assistant/chat | Integration | 📋 |
| AI3 | Analyze request, recommend listings | N/A | ai-assistant | Search listings in service | Integration | 📋 |
| AI4 | Suggest categories | N/A | ai-assistant | Category lookup | Integration | 📋 |
| AI5 | Explain conditions, pricing, processes | N/A | ai-assistant | FAQ context | Integration | 📋 |
| AI6 | Answer buying/selling/payment/review FAQs | N/A | ai-assistant | FAQ context | Integration | 📋 |
| AI7 | Never invent listings/prices/availability | N/A | ai-assistant | Grounded in real data | Unit | 📋 |
| AI8 | Loading indicators | Chat widget | N/A | N/A | Visual | 📋 |
| AI9 | Handle API errors gracefully | Chat widget | ai-assistant | Error responses | Integration | 📋 |
| AI10 | AI keys in backend env only | N/A | ai-assistant | GEMINI_API_KEY | Manual | 📋 |
| AI11 | All AI calls via backend | Chat widget | ai-assistant | POST /api/ai-assistant/chat | Integration | 📋 |
| AI12 | Only safe platform data exposed | N/A | ai-assistant | Sanitized listing data | Unit | 📋 |

---

## Analytics (Challenge 4)

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| AN1 | Total listings/orders/revenue per seller | /dashboard/seller | analytics | GET /api/stats/seller | Integration | 📋 |
| AN2 | Monthly revenue trends | /dashboard/seller, /dashboard/admin | analytics | GET /api/stats/seller, /api/stats/admin | Integration | 📋 |
| AN3 | Listing status distribution | /dashboard/seller, /dashboard/admin | analytics | GET /api/stats/seller, /api/stats/admin | Integration | 📋 |
| AN4 | Popular categories by listing count | /dashboard/admin | analytics | GET /api/stats/admin | Integration | 📋 |
| AN5 | Monthly order trends | /dashboard/user, /dashboard/seller, /dashboard/admin | analytics | GET /api/stats/* | Integration | 📋 |
| AN6 | Platform-wide stats (admin) | /dashboard/admin | analytics | GET /api/stats/admin | Integration | 📋 |
| AN7 | Pending seller application counts/trends | /dashboard/admin | analytics | GET /api/stats/admin | Integration | 📋 |
| AN8 | Aggregation operators ($match,$group,$project,$lookup,$sort) | N/A | analytics | Pipeline files | Unit | 📋 |
| AN9 | All stats calculated on backend | Dashboard pages | analytics | All /api/stats/* | Integration | 📋 |

---

## Navbar & Footer

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| N1 | Logo + website name | All (site layout) | N/A | N/A | Visual | 📋 |
| N2 | Navigation links (Home, Listings, Categories, About, Contact) | All (site layout) | N/A | N/A | Visual | 📋 |
| N3 | Search bar | All (site layout) | N/A | N/A | Visual | 📋 |
| N4 | Login/Register buttons (unauthenticated) | All (site layout) | N/A | N/A | Visual | 📋 |
| N5 | User menu (profile, dashboard, orders, wishlist, profile, logout) | All (site layout) | N/A | N/A | Visual | 📋 |
| N6 | My Listings (sellers only) | All (site layout) | N/A | N/A | Visual | 📋 |
| N7 | Responsive hamburger menu | All (site layout) | N/A | N/A | Visual | 📋 |
| F1 | Logo + description | All (site layout) | N/A | N/A | Visual | 📋 |
| F2 | Quick navigation links | All (site layout) | N/A | N/A | Visual | 📋 |
| F3 | About, Contact, Terms links | All (site layout) | N/A | N/A | Visual | 📋 |
| F4 | Contact info + social media (X logo) | All (site layout) | N/A | N/A | Visual | 📋 |
| F5 | Copyright | All (site layout) | N/A | N/A | Visual | 📋 |
| F6 | Newsletter section (UI only) | All (site layout) | N/A | N/A | Visual | 📋 |

---

## Additional Requirements

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| AR1 | Skeleton loaders/spinners | All data fetching | N/A | N/A | Visual | 📋 |
| AR2 | Loading during auth, listing creation, payment | Auth, listing, checkout | N/A | N/A | Visual | 📋 |
| AR3 | Custom 404 page | /404 | N/A | N/A | Visual | 📋 |
| AR4 | Unauthorized access page | /unauthorized | N/A | N/A | Visual | 📋 |
| AR5 | User-friendly API error messages | All | N/A | Error responses | Visual | 📋 |
| AR6 | Return to homepage button | Error pages | N/A | N/A | Visual | 📋 |
| AR7 | Form validation (frontend + backend) | All forms | All modules | Zod validation | Unit + Integration | 📋 |
| AR8 | Meaningful validation messages | All forms | All modules | Zod error formatting | Visual | 📋 |
| AR9 | Validate price, images, category for listings | Create/Edit listing | listing | POST/PATCH /api/listings | Integration | 📋 |
| AR10 | Prevent price manipulation | N/A | listing | Amount from DB | Unit | 📋 |
| AR11 | Toast notifications | All | notification | GET /api/notifications | Visual + Integration | 📋 |
| AR12 | Notify listing approved/rejected | N/A | listing + notification | Service events | Integration | 📋 |
| AR13 | Notify seller app approved/rejected | N/A | seller-application + notification | Service events | Integration | 📋 |
| AR14 | Notify seller on order placed | N/A | order + notification | Service events | Integration | 📋 |
| AR15 | Notify buyer on payment success | N/A | payment + notification | Service events | Integration | 📋 |
| AR16 | Order status updates in dashboard | Dashboard pages | notification | GET /api/notifications | Integration | 📋 |
| AR17 | Mobile, tablet, desktop responsive | All pages | N/A | N/A | Visual | 📋 |
| AR18 | Dashboard tables usable on mobile | Dashboard pages | N/A | N/A | Visual | 📋 |
| AR19 | Forms, cards, charts, nav adapt | All pages | N/A | N/A | Visual | 📋 |

---

## Design Requirements

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| D1 | Unique visual identity | All pages | N/A | N/A | Visual | 📋 |
| D2 | Professional color palette | All pages | N/A | N/A | Visual | 📋 |
| D3 | Consistent typography & spacing | All pages | N/A | N/A | Visual | 📋 |
| D4 | Consistent button styles | All pages | N/A | N/A | Visual | 📋 |
| D5 | Consistent navbar logo & headings | All pages | N/A | N/A | Visual | 📋 |
| D6 | Grid layouts with equal image dimensions | Listings, categories | N/A | N/A | Visual | 📋 |
| D7 | Equal card height/width | Listings, categories | N/A | N/A | Visual | 📋 |
| D8 | High-quality relevant images | All pages | N/A | N/A | Visual | 📋 |
| D9 | Avoid excessive gradients/animations/clutter | All pages | N/A | N/A | Visual | 📋 |
| D10 | Consistent border radius, shadows, spacing | All pages | N/A | N/A | Visual | 📋 |
| D11 | All pages responsive | All pages | N/A | N/A | Visual | 📋 |
| D12 | New X logo (not Twitter bird) | Footer, social links | N/A | N/A | Visual | 📋 |
| D13 | Appropriate hover effects & feedback | All interactive | N/A | N/A | Visual | 📋 |

---

## Dashboard UI Requirements

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| DU1 | Responsive sidebar & navigation | All dashboards | N/A | N/A | Visual | 📋 |
| DU2 | Consistent color theme | All dashboards | N/A | N/A | Visual | 📋 |
| DU3 | Full-width layout | All dashboards | N/A | N/A | Visual | 📋 |
| DU4 | Charts & graphs for data viz | All dashboards | N/A | N/A | Visual | 📋 |
| DU5 | User profile in header | All dashboards | N/A | N/A | Visual | 📋 |
| DU6 | Consistent table & card designs | All dashboards | N/A | N/A | Visual | 📋 |
| DU7 | Search & filter sections | Applicable dashboards | N/A | N/A | Visual | 📋 |
| DU8 | Proper empty & loading states | All dashboards | N/A | N/A | Visual | 📋 |
| DU9 | Confirmation dialogs (delete, cancel) | All dashboards | N/A | N/A | Visual | 📋 |

---

## Optional Requirements (Distinction)

| # | Requirement | Frontend Route | Backend Module | API Endpoint | Test | Status |
|---|-------------|----------------|----------------|--------------|------|--------|
| O1 | Real-time messaging (buyer-seller chat) | Listing details | chat (optional) | WebSocket | Optional | 📋 |
| O2 | Wishlist price drop notifications | Wishlist | notification | Scheduled job | Optional | 📋 |
| O3 | PDF invoice/receipt generation | Order details | payment | PDF generation | Optional | 📋 |
| O4 | Featured listings (seller promotion) | Seller dashboard | listing | POST /api/listings/:id/feature | Optional | 📋 |
| O5 | Email notifications | N/A | notification | Email service | Optional | 📋 |

---

## Summary

| Category | Total Requirements | Planned | Documented | Implemented | Tested |
|----------|-------------------|---------|------------|-------------|--------|
| Core Grading | 14 | 14 | 0 | 0 | 0 |
| Authentication | 16 | 16 | 0 | 0 | 0 |
| Home Page | 9 | 9 | 0 | 0 | 0 |
| Public Pages | 14 | 14 | 0 | 0 | 0 |
| Search/Filter/Pagination | 10 | 10 | 0 | 0 | 0 |
| User Dashboard | 12 | 12 | 0 | 0 | 0 |
| Seller Dashboard | 15 | 15 | 0 | 0 | 0 |
| Admin Dashboard | 13 | 13 | 0 | 0 | 0 |
| Payment | 11 | 11 | 0 | 0 | 0 |
| AI Integration | 12 | 12 | 0 | 0 | 0 |
| Analytics | 9 | 9 | 0 | 0 | 0 |
| Navbar/Footer | 13 | 13 | 0 | 0 | 0 |
| Additional | 19 | 19 | 0 | 0 | 0 |
| Design | 13 | 13 | 0 | 0 | 0 |
| Dashboard UI | 9 | 9 | 0 | 0 | 0 |
| Optional | 5 | 5 | 0 | 0 | 0 |
| **TOTAL** | **194** | **194** | **0** | **0** | **0** |

---

## Notes

- This matrix will be updated as implementation progresses.
- Status changes: 📋 → 📝 → ⚙️ → ✅
- Each requirement must reach ✅ Tested before considering complete.
- Critical path items (auth, payments, RBAC) prioritized for early implementation.