# Bechedaw.com - Project Overview

## Purpose

This document provides a high-level introduction to the Bechedaw.com marketplace project, including the problem statement, objectives, stakeholders, core features, and technology stack.

## Problem Statement

Buying and selling pre-owned goods in Bangladesh currently happens through fragmented, untrustworthy channels:

1. **Social Media Groups** - Facebook groups, WhatsApp groups with no verification
2. **No Structured Search** - Impossible to find specific products at specific price ranges
3. **No Secure Payments** - Cash-based or risky manual transfers
4. **No Accountability** - No seller verification, buyer reviews, or admin oversight
5. **No Analytics** - Platform owners have no visibility into fraudulent behavior

## Objectives

Build a centralized, verified, and searchable community marketplace that provides:

- **Trust & Verification**: Admin-approved sellers, moderated listings, buyer reviews
- **Structured Discovery**: Advanced search, filtering, sorting, pagination, category browsing
- **Secure Transactions**: SSLCommerz integration with server-side validation
- **Role-Based Access**: Admin, User (Buyer), Seller with strict RBAC
- **Analytics**: MongoDB aggregation pipelines for all three dashboards
- **AI Assistance**: Google Gemini-powered shopping assistant

## Stakeholders

| Role | Description | Key Capabilities |
|------|-------------|------------------|
| **Admin** | Platform owner/operator | Full platform management, user/seller/listing moderation, analytics |
| **User (Buyer)** | Registered buyer | Browse, search, purchase, wishlist, reviews, order tracking |
| **Seller** | Verified seller (admin-approved) | Create/manage listings, handle sales, purchase as buyer, seller analytics |

## Core Features

### Marketplace Features
- **Listings**: Create, edit, delete, moderation workflow (pending → active/rejected → sold)
- **Categories**: Hierarchical categories with images, admin CRUD
- **Search & Discovery**: Full-text search, filters (category, price, condition, location), sorting, pagination
- **Featured Listings**: Admin-curated featured products on homepage

### Transaction Features
- **Checkout**: Shipping details, payment initiation
- **Payments**: SSLCommerz integration with callbacks (success/fail/cancel/IPN)
- **Order Management**: Status transitions (pending → confirmed → shipped → delivered)
- **Reservation System**: Listing reservation during payment with expiry handling

### Trust & Safety
- **Seller Verification**: Admin approval required, NID/document upload
- **Buyer Reviews**: Rating + comment for delivered orders only, once per order
- **Admin Moderation**: Ban users, suspend sellers, approve/reject listings, feature listings
- **Notifications**: Real-time updates for key events

### Intelligence
- **AI Shopping Assistant**: Bechedaw Assistant (Gemini) for product discovery and FAQs
- **Analytics Dashboards**: Role-specific metrics via aggregation pipelines

## Technology Stack

### Frontend (bechedaw-client)
| Category | Technology |
|----------|------------|
| Framework | Next.js 15 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| UI Components | ShadCN UI |
| Animation | Motion / Framer Motion |
| Auth Client | BetterAuth Client |
| Validation | Zod |
| State/Forms | React Hook Form + Zod |

### Backend (bechedaw-server)
| Category | Technology |
|----------|------------|
| Runtime | Node.js 20+ |
| Framework | Express.js |
| Language | TypeScript |
| Database | MongoDB (Native Driver) |
| Auth | BetterAuth (MongoDB Adapter + JWT Plugin) |
| Validation | Zod |
| Payment | SSLCommerz |
| AI | Google Gemini API |
| Image Upload | ImgBB (public), S3/Local (private) |
| Testing | Jest + Supertest |

### Infrastructure
| Component | Technology |
|-----------|------------|
| Database | MongoDB Replica Set (required for transactions) |
| Containerization | Docker / Docker Compose (dev) |
| CI/CD | GitHub Actions (planned) |
| Monitoring | Health checks, structured logging |

## Architecture Style

**Modular Monolith** - Single Express.js application organized into domain modules with clear boundaries:

```
src/modules/
├── user/                   # Profile, wishlist, admin user management
├── seller-application/     # Seller upgrade applications
├── category/               # Category CRUD
├── listing/                # Listing CRUD, search, moderation
├── order/                  # Order lifecycle, reservations
├── payment/                # Payment initiation, callbacks, validation
├── review/                 # Reviews, testimonials
├── notification/           # User notifications
├── analytics/              # Aggregation pipelines
├── upload/                 # Image/document upload
└── ai-assistant/           # Gemini integration
```

Each module follows: **routes → controller → service → repository** pattern.

## External Integrations

| Integration | Purpose | Security |
|-------------|---------|----------|
| **BetterAuth** | Authentication & session management | JWT with JWKS verification |
| **SSLCommerz** | Payment gateway (Bangladesh) | Server-side validation API, IPN verification |
| **Google Gemini** | AI shopping assistant | API key in backend env only |
| **ImgBB** | Public listing image hosting | API key in backend env only |
| **Private Storage** | NID/document storage | S3 signed URLs or local proxy, admin-only access |

## Project Constraints

- **Two separate Git repositories** (client/server)
- **Next.js rewrites `/api/*` to Express server**
- **MongoDB Replica Set required** for transaction support
- **Grading requirements**: 20 client commits, 12 server commits, specific README content
- **Deployment**: Must work in production without CORS/404/504 errors

## Related Documents

- [Requirements Traceability](01-requirements-traceability.md)
- [Architecture](02-architecture.md)
- [Folder Structure](03-folder-structure.md)
- [Database Design](04-database.md)
- [Authentication & RBAC](05-authentication-rbac.md)
- [Domain Workflows](06-domain-workflows.md)
- [Integrations](07-integrations.md)
- [Security](08-security.md)
- [Testing](09-testing.md)
- [Deployment](10-deployment.md)
- [Implementation Roadmap](11-implementation-roadmap.md)
- [API Specification](api/openapi.yaml)