# Bechedaw Server Documentation

This directory contains all backend architecture, design, and implementation documentation for the Bechedaw.com marketplace server.

## Documentation Index

| Document | Description |
|----------|-------------|
| [requirements.md](requirements.md) | Original project requirements (source of truth) |
| [00-project-overview.md](00-project-overview.md) | Project introduction, problem statement, objectives, stakeholders, core features, tech stack |
| [01-requirements-traceability.md](01-requirements-traceability.md) | Maps every requirement to frontend route, backend module, API endpoint, and test |
| [02-architecture.md](02-architecture.md) | Overall architecture, client-server communication, modular monolith, Mermaid diagrams |
| [03-folder-structure.md](03-folder-structure.md) | Complete final Client and Server folder trees |
| [04-database.md](04-database.md) | All collections, schemas, indexes, ID strategy, aggregation requirements |
| [05-authentication-rbac.md](05-authentication-rbac.md) | BetterAuth config, JWT transport, JWKS, session lifecycle, registration flows, RBAC |
| [06-domain-workflows.md](06-domain-workflows.md) | Seller application, listing moderation, order lifecycle, payment lifecycle, reservation expiry, refund, review eligibility |
| [07-integrations.md](07-integrations.md) | SSLCommerz, Google Gemini, ImgBB, private document storage |
| [08-security.md](08-security.md) | RBAC, ownership checks, validation, rate limiting, CORS, Helmet, payment security |
| [09-testing.md](09-testing.md) | Unit, integration, e2e tests, critical scenarios, acceptance criteria |
| [10-deployment.md](10-deployment.md) | Client/server deployment, MongoDB Replica Set, env vars, CORS, route refresh verification |
| [11-implementation-roadmap.md](11-implementation-roadmap.md) | Dependency-based phases, goals, deliverables, acceptance criteria, commit strategy |
| [api/openapi.yaml](api/openapi.yaml) | Authoritative OpenAPI 3.1 specification |

## Architecture Decision Records (ADRs)

| ADR | Title | Status |
|-----|-------|--------|
| [ADR-001](decisions/ADR-001-authentication.md) | Authentication Strategy with BetterAuth | Proposed |
| [ADR-002](decisions/ADR-002-role-management.md) | Role and Seller Status Management | Proposed |
| [ADR-003](decisions/ADR-003-order-payment.md) | Order and Payment Lifecycle | Proposed |
| [ADR-004](decisions/ADR-004-database-id-strategy.md) | Database ID Strategy | Proposed |
| [ADR-005](decisions/ADR-005-private-document-storage.md) | Private Document Storage for NID | Proposed |
| [ADR-006](decisions/ADR-006-api-contract.md) | API Contract Management | Proposed |

## Quick Reference

### Technology Stack
- **Runtime**: Node.js 20+ (TypeScript)
- **Framework**: Express.js
- **Database**: MongoDB (native driver, Replica Set required for transactions)
- **Authentication**: BetterAuth (MongoDB adapter + JWT plugin)
- **Payment**: SSLCommerz
- **AI**: Google Gemini API
- **Image Upload**: ImgBB (public), Private S3/Local (documents)
- **Validation**: Zod

### Core Collections
- `users` (BetterAuth managed + app fields)
- `categories`
- `listings`
- `orders`
- `payments`
- `reviews`
- `sellerApplications`
- `notifications`
- BetterAuth: `sessions`, `accounts`, `verifications`, `jwks`

### Key Architectural Decisions
1. **Modular Monolith**: Each domain module follows routes → controller → service → repository pattern
2. **JWT via BetterAuth Plugin**: Express verifies tokens using JWKS from BetterAuth
3. **Reservation Worker**: Background process handles listing reservation expiry (not TTL index)
4. **Private Document Storage**: NID documents stored in S3/local with signed URLs for admin access only
5. **Single API Contract**: OpenAPI spec in server repo is the source of truth

## Getting Started (Development)

```bash
# Install dependencies
npm install

# Copy environment template
cp .env.example .env.local

# Start MongoDB Replica Set (required for transactions)
docker-compose up -d

# Run development server
npm run dev

# Run tests
npm test

# Build for production
npm run build
```

## Environment Variables

See [.env.example](../.env.example) for all required variables.

### Required for Development
- `MONGODB_URI` - MongoDB Replica Set connection string
- `BETTER_AUTH_SECRET` - 32+ character secret
- `SSLCOMMERZ_STORE_ID` / `SSLCOMMERZ_STORE_PASSWORD` - Payment gateway credentials
- `GEMINI_API_KEY` - Google Gemini API key
- `IMGBB_API_KEY` - ImgBB API key for public images

## Repository Structure

```
bechedaw-server/
├── src/
│   ├── config/         # Environment, DB connection
│   ├── lib/            # BetterAuth, JWKS, crypto, errors
│   ├── middleware/     # Auth, RBAC, validation, rate limiting
│   ├── infrastructure/ # SSLCommerz, Gemini, ImgBB, Storage clients
│   ├── modules/        # Domain modules (user, listing, order, payment, etc.)
│   ├── routes/         # Route mounting
│   ├── scripts/        # Seed scripts, index creation
│   └── types/          # TypeScript extensions
├── tests/              # Unit and integration tests
├── docs/               # This documentation
└── package.json
```

## Related Documentation

- [Client Documentation](../bechedaw-client/docs/README.md)
- [Project Requirements](../requirements.md)

## What to Submit

- Admin Email: **TODO** (e.g., admin@bechedaw.com)
- Admin Password: **TODO**
- Live Site Link: **TODO** (e.g., https://bechedaw.com)
- GitHub Repository (Server): **TODO** (e.g., https://github.com/username/bechedaw-server)
- GitHub Repository (Client): **TODO** (e.g., https://github.com/username/bechedaw-client)

## Test Credentials (Placeholders)

| Role | Email | Password |
|------|-------|----------|
| Admin | admin@bechedaw.com | **TODO** |
| Seller | seller@bechedaw.com | **TODO** |
| User | user@bechedaw.com | **TODO** |

## Key npm Packages

- `better-auth` - Authentication
- `@better-auth/mongodb-adapter` - MongoDB adapter
- `express` - Web framework
- `mongodb` - Native MongoDB driver
- `zod` - Validation
- `jose` - JWT/JWKS
- `sslcommerz` - Payment gateway
- `@google/generative-ai` - Gemini AI
- `axios` - HTTP client
- `helmet` - Security headers
- `cors` - CORS
- `express-rate-limit` - Rate limiting
- `pino` - Logging
- `@aws-sdk/client-s3` - S3 storage
- `jest` - Testing
- `supertest` - Integration testing