# Bechedaw Server - Database Reference

This document serves as the authoritative database reference for the Bechedaw server. It complements the main database design document (`04-database.md`) with implementation-specific details.

## Collections Overview

| Collection | Type | Managed By | Description |
|------------|------|------------|-------------|
| `users` | Application + BetterAuth | BetterAuth + App | All platform accounts |
| `sessions` | BetterAuth | BetterAuth | Session tokens |
| `accounts` | BetterAuth | BetterAuth | OAuth accounts, password hashes |
| `verifications` | BetterAuth | BetterAuth | Email verification tokens |
| `jwks` | BetterAuth | BetterAuth | JSON Web Key Set |
| `categories` | Application | App | Product categories |
| `listings` | Application | App | Product listings |
| `orders` | Application | App | Purchase orders |
| `payments` | Application | App | Payment transactions |
| `reviews` | Application | App | Buyer reviews |
| `sellerApplications` | Application | App | Seller upgrade requests |
| `notifications` | Application | App | User notifications |

## Connection & Configuration

### MongoDB Connection
- **Driver**: Native MongoDB Node.js driver (not Mongoose)
- **Connection Pool**: Singleton pattern via `src/config/db.ts`
- **Replica Set**: Required for transactions (docker-compose for dev, Atlas for prod)
- **Database Name**: `bechedaw` (configurable via `MONGODB_DB` env var)

### Indexes
All indexes are created via `scripts/create-indexes.ts` during deployment. See `04-database.md` for complete index definitions.

## BetterAuth Integration

### Collections Managed by BetterAuth
BetterAuth manages the following collections automatically:
- `users` - User accounts (extended with app fields via `additionalFields`)
- `sessions` - Session tokens
- `accounts` - OAuth accounts and password credentials
- `verifications` - Email/phone verification tokens
- `jwks` - JSON Web Key Set for JWT verification

### User Document Extension
The `users` collection is extended with application-specific fields via BetterAuth's `additionalFields`:
```typescript
additionalFields: {
  role: { type: "string", default: "user", input: false },
  sellerStatus: { type: "string", default: null, input: false },
  businessName: { type: "string", default: null, input: false },
  businessDescription: { type: "string", default: null, input: false },
  nidDocumentKey: { type: "string", default: null, input: false },
  phone: { type: "string", default: null },
  address: { type: "string", default: null },
  isBanned: { type: "boolean", default: false, input: false },
  wishlist: { type: "array", default: [] }
}
```

**Important**: All `input: false` fields are server-controlled and cannot be set via public registration.

## Migration & Seeding

### Seed Scripts
| Script | Purpose |
|--------|---------|
| `seed-admin.ts` | Creates admin user (idempotent) |
| `seed-categories.ts` | Seeds default categories (idempotent) |
| `seed-demo.ts` | Creates demo users/listings (dev only) |
| `create-indexes.ts` | Creates all MongoDB indexes |

Run with: `npm run db:seed:admin && npm run db:seed:categories`

## Data Integrity Rules

1. **User IDs**: BetterAuth uses string IDs (not ObjectId). All references in app collections use string type.
2. **ObjectId Usage**: Only for app-managed collections (categories, listings, orders, payments, reviews, sellerApplications, notifications).
3. **Soft Deletes**: Listings use `deletedAt` timestamp; never hard delete.
4. **Atomic Operations**: Order creation + listing reservation uses MongoDB transactions.
5. **Idempotency**: All payment callbacks are idempotent; duplicate processing is safe.

---

## Related Documents
- [Database Design](04-database.md) - Full schema, indexes, relationships
- [Authentication & RBAC](05-authentication-rbac.md) - BetterAuth configuration
- [Domain Workflows](06-domain-workflows.md) - State machines and business logic