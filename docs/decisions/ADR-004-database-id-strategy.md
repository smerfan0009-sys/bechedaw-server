# ADR-004: Database ID Strategy

## Status
**Proposed** - Requires approval

## Context

MongoDB uses ObjectId by default, but BetterAuth uses string IDs for users. Need a consistent ID strategy across all collections and references.

## Decision

### ID Types by Collection

| Collection | ID Type | Reason |
|------------|---------|--------|
| `users` (BetterAuth) | **String** | BetterAuth default, UUID-like |
| `sessions` | String | BetterAuth managed |
| `accounts` | String | BetterAuth managed |
| `verifications` | String | BetterAuth managed |
| `jwks` | String | BetterAuth managed |
| `categories` | **ObjectId** | App-controlled, standard MongoDB |
| `listings` | **ObjectId** | App-controlled, standard MongoDB |
| `orders` | **ObjectId** | App-controlled, standard MongoDB |
| `payments` | **ObjectId** | App-controlled, standard MongoDB |
| `reviews` | **ObjectId** | App-controlled, standard MongoDB |
| `sellerApplications` | **ObjectId** | App-controlled, standard MongoDB |
| `notifications` | **ObjectId** | App-controlled, standard MongoDB |

### Reference Conventions

```typescript
// User references (BetterAuth string IDs)
interface Listing {
  sellerId: string;        // BetterAuth user ID
  approvedBy: string | null;
  reservedBy: string | null;
}

interface Order {
  buyerId: string;         // BetterAuth user ID
  sellerId: string;        // BetterAuth user ID
}

interface Review {
  reviewerId: string;      // BetterAuth user ID
  sellerId: string;        // BetterAuth user ID
}

interface SellerApplication {
  userId: string;          // BetterAuth user ID
  reviewedBy: string | null;
}

interface Notification {
  userId: string;          // BetterAuth user ID
}

// Non-user references (ObjectId)
interface Listing {
  categoryId: ObjectId;    // categories._id
}

interface Order {
  listingId: ObjectId;     // listings._id
}

interface Review {
  listingId: ObjectId;     // listings._id
}
```

### Critical Rules

1. **NEVER convert `payload.sub` to ObjectId**
   ```typescript
   // WRONG
   const userId = new ObjectId(payload.sub);
   
   // CORRECT
   const userId = payload.sub; // String
   const user = await db.collection("users").findOne({ _id: userId });
   ```

2. **Wishlist stores stringified ObjectIds**
   ```typescript
   interface User {
     wishlist: string[];  // e.g., ["507f1f77bcf86cd799439011", "507f1f77bcf86cd799439012"]
   }
   ```

3. **Query by user ID uses string**
   ```typescript
   // CORRECT
   db.listings.find({ sellerId: userId }); // userId is string
   
   // WRONG
   db.listings.find({ sellerId: new ObjectId(userId) });
   ```

4. **ObjectId generation for app collections**
   ```typescript
   // Let MongoDB generate _id on insert
   const result = await db.collection("listings").insertOne(doc);
   // result.insertedId is ObjectId
   ```

5. **TypeScript types**
   ```typescript
   // User ID type
   type UserId = string;
   
   // Entity ID type
   type EntityId = ObjectId;
   
   // In models:
   interface Listing {
     _id: EntityId;
     sellerId: UserId;
     categoryId: EntityId;
   }
   ```

## Consequences

### Positive
- Clear separation: BetterAuth IDs (string) vs App IDs (ObjectId)
- No conversion needed for user references
- Leverages MongoDB ObjectId benefits for app collections (timestamp, sorting)
- Consistent with BetterAuth defaults

### Negative
- Two ID types in codebase
- Must be careful in queries and types
- Wishlist requires string conversion

### Risks
- **Accidental ObjectId conversion** → Lint rule, code review, TypeScript types
- **Mixed queries** → Centralize in repositories, never in controllers

## Alternatives Considered

| Alternative | Rejected Because |
|-------------|------------------|
| Force BetterAuth to use ObjectId | Requires custom adapter, breaks BetterAuth internals |
| Use string IDs everywhere | Lose ObjectId benefits (timestamp, sorting, compact) |
| Use ObjectId for users | BetterAuth doesn't support it natively |

## Implementation Notes

1. **Zod schemas** validate user IDs as strings, entity IDs as ObjectId strings (24 hex chars)
   ```typescript
   z.string().regex(/^[0-9a-fA-F]{24}$/) // For ObjectId strings
   ```

2. **Repository layer** handles ID types correctly
3. **Service layer** passes IDs as-is
4. **Controller** receives string params, passes to service

## Related Documents
- [Database Design](04-database.md)
- [Authentication & RBAC](05-authentication-rbac.md)

## Approval Required
- [ ] Architecture review
- [ ] Implementation can begin