# ADR-002: Role and Seller Status Management

## Status
**Proposed** - Requires approval

## Context

Bechedaw.com has three platform roles with seller-specific status tracking:
- **Roles**: admin, user, seller
- **Seller Statuses**: pending, approved, rejected, suspended
- **Ban Status**: isBanned (separate from seller status)

Need clear state transitions and access control rules.

## Decision

### Role Model

```typescript
type Role = "admin" | "user" | "seller";

type SellerStatus = 
  | "pending"     // Awaiting admin approval
  | "approved"    // Can sell, access seller dashboard
  | "rejected"    // Denied (registration or upgrade)
  | "suspended"   // Admin suspended (was approved)
  | null;         // For non-sellers
```

### State Transitions

```mermaid
stateDiagram-v2
    [*] --> BuyRegistration: "role=user"
    BuyRegistration --> UserActive
    
    [*] --> SellRegistration: "role=seller, sellerStatus=pending"
    SellRegistration --> SellerPending
    
    UserActive --> UpgradeApplication: "Submit application"
    UpgradeApplication --> UpgradePending
    
    SellerPending --> AdminReview
    UpgradePending --> AdminReview
    
    AdminReview --> Approved: "Admin approves"
    AdminReview --> Rejected: "Admin rejects"
    
    Approved --> SellerApproved: "Registration: role=seller, status=approved\nUpgrade: role=seller, status=approved"
    
    Rejected --> RegistrationRejected: "Registration: role=seller, status=rejected"
    Rejected --> UpgradeRejected: "Upgrade: role=user, status=null"
    
    SellerApproved --> SellerSuspended: "Admin suspends"
    SellerApproved --> SellerBanned: "Admin bans"
    
    SellerSuspended --> SellerApproved: "Admin re-approves"
    SellerSuspended --> SellerBanned: "Admin bans"
    
    RegistrationRejected --> SellerApproved: "Admin re-approves"
    RegistrationRejected --> SellerBanned: "Admin bans"
    
    UpgradeRejected --> UpgradeApplication: "User can reapply"
    UpgradeRejected --> SellerBanned: "Admin bans"
    
    SellerBanned --> [*]: "Account locked"
```

### Registration Flows

| Flow | Trigger | Initial State | Application Created |
|------|---------|---------------|---------------------|
| New Buyer | Register "Buy" | role=user, sellerStatus=null | No |
| New Seller | Register "Sell" | role=seller, sellerStatus=pending | Yes (minimal) |
| Upgrade | User applies | role=user, sellerStatus=null | Yes (full) |
| Admin Promote | Admin action | role=user → seller, status=approved | No |

### Access Control Rules

| Resource | Admin | Approved Seller | Pending/Rejected Seller | User |
|----------|-------|-----------------|------------------------|------|
| Seller Dashboard | ✅ | ✅ | Status page only | ❌ |
| Create Listing | ✅ | ✅ | ❌ | ❌ |
| Seller APIs | ✅ | ✅ | ❌ | ❌ |
| Buyer Features | ✅ | ✅ | ✅ | ✅ |
| Admin Panel | ✅ | ❌ | ❌ | ❌ |

### Ban vs Suspend

| Action | Field | Effect |
|--------|-------|--------|
| Ban | `isBanned = true` | Complete lockout, all listings hidden |
| Suspend Seller | `sellerStatus = suspended` | Seller features disabled, listings hidden, buyer features retained |
| Unban | `isBanned = false` | Restore access |
| Unsuspend | `sellerStatus = approved` | Restore seller features |

## Consequences

### Positive
- Clear separation of role vs seller status
- Ban independent of seller status
- Suspended sellers retain buyer access
- Rejected upgrade keeps user as buyer
- Admin promotion is direct (no application needed)

### Negative
- Two status fields to track (role + sellerStatus)
- Complex state diagram
- Must check both on every request

### Risks
- **Inconsistent state** → Mitigate with DB constraints and service-layer validation
- **Race conditions** → Use transactions for status changes
- **Forgotten checks** → Centralize in middleware

## Alternatives Considered

| Alternative | Rejected Because |
|-------------|------------------|
| Single `status` field with all values | Mixes role and seller status, confusing |
| Separate `sellers` collection | Duplicates user data, complex joins |
| Role = "pending_seller" | Not a real role, breaks RBAC |

## Implementation Notes

1. **Middleware** checks both `role` and `sellerStatus`:
   - `requireApprovedSeller`: `role === "seller" && sellerStatus === "approved"`
   - `requireRole("seller")`: allows pending/rejected (for status page)
   
2. **BetterAuth additionalFields** with `input: false` for server-controlled fields

3. **Hook on registration** sets initial role/status and creates application

4. **Admin actions** use service methods that update both application and user atomically

## Related Documents
- [Authentication & RBAC](05-authentication-rbac.md)
- [Domain Workflows](06-domain-workflows.md)
- [Database Design](04-database.md)

## Approval Required
- [ ] Architecture review
- [ ] Product review
- [ ] Implementation can begin