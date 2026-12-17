# ADR-001: Authentication Strategy with BetterAuth

## Status
**Proposed** - Requires approval

## Context

Bechedaw.com requires secure authentication with:
- Email/password registration and login
- Google OAuth (optional)
- Role-based access control (admin, user, seller)
- Seller approval workflow (pending/approved/rejected/suspended)
- Account ban capability
- Session persistence across page refreshes
- Secure token transport to Express API

## Decision

Use **BetterAuth** with:
- **MongoDB Adapter** for user/session storage
- **JWT Plugin** for token issuance
- **Session Cookies** for browser session management
- **JWKS Endpoint** for Express token verification

### Architecture

```
┌─────────────┐     Cookie + JWT      ┌─────────────┐
│   Browser   │ ◀──────────────────▶  │  BetterAuth │
│  (Next.js)  │   /api/auth/*         │  (Express)  │
└──────┬──────┘                       └──────┬──────┘
       │                                     │
       │ Authorization: Bearer <accessToken> │
       ▼                                     ▼
┌─────────────────────────────────────────────────┐
│              Express API                        │
│  Middleware: jwtVerify(token, JWKS)             │
│  → Load user from DB                            │
│  → Check isBanned, role, sellerStatus           │
└─────────────────────────────────────────────────┘
```

### BetterAuth Configuration

```typescript
// Key settings
basePath: "/api/auth"                    // All auth routes under /api/auth/*
user: { modelName: "users" }             // Use 'users' collection
fields: { image: "profileImage" }        // Map image field
additionalFields: {
  role: { type: "string", default: "user", input: false },
  sellerStatus: { type: "string", default: null, input: false },
  // ... other server-controlled fields
}
plugins: [jwt({ issuer: "bechedaw-server", audience: "bechedaw-client" })]
session: { cookieCache: { enabled: true, maxAge: 7d } }
```

### JWT Verification (Express)

```typescript
// JWKS from BetterAuth
const JWKS = createRemoteJWKSet(new URL(`${BETTER_AUTH_URL}/api/auth/jwks`));

// Verify on every protected request
const { payload } = await jwtVerify(token, JWKS, {
  issuer: "bechedaw-server",
  audience: "bechedaw-client",
});

// CRITICAL: Re-read user from DB every request
const user = await db.collection("users").findOne({ _id: payload.sub });
// Ensures ban/status changes apply immediately
```

## Consequences

### Positive
- Battle-tested auth library with MongoDB adapter
- Built-in JWT plugin with JWKS rotation
- Session cookies + JWT for flexible transport
- Automatic token refresh via cookies
- Social login providers built-in
- Password hashing in separate `accounts` collection

### Negative
- Additional dependency
- Learning curve for BetterAuth patterns
- Must ensure JWKS endpoint accessible
- Token format tied to BetterAuth version

### Risks
- **JWKS endpoint downtime** → Mitigate with caching (1hr TTL)
- **Token format changes** → Pin BetterAuth version, test on updates
- **Clock skew** → Allow 30s tolerance in jwtVerify

## Alternatives Considered

| Alternative | Rejected Because |
|-------------|------------------|
| Custom JWT + bcrypt | Reinventing auth, security risks |
| NextAuth.js | Server is Express, not Next.js API routes |
| Passport.js + custom JWT | More boilerplate, less maintained |
| Clerk/Auth0 | Cost, vendor lock-in, less control |

## Implementation Notes

1. **Server-controlled fields** (`role`, `sellerStatus`, `isBanned`, `businessName`, `nidDocumentKey`) MUST have `input: false` in BetterAuth config
2. **Registration hook** auto-creates seller application for "Sell" registrations
3. **Admin promotion** directly updates user document (bypasses BetterAuth)
4. **Password validation** via BetterAuth `passwordValidator` option
5. **Google OAuth** configured in BetterAuth `socialProviders`

## Related Documents
- [Authentication & RBAC](05-authentication-rbac.md)
- [Database Design](04-database.md)
- [API Specification](api/openapi.yaml)

## Approval Required
- [ ] Architecture review
- [ ] Security review
- [ ] Implementation can begin