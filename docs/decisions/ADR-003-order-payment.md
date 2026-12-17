# ADR-003: Order and Payment Lifecycle

## Status
**Proposed** - Requires approval

## Context

Order and payment processing is the most critical and complex part of the marketplace. Must handle:
- Atomic listing reservation during payment
- SSLCommerz payment gateway integration
- Idempotent callback processing (browser + IPN)
- Server-side payment validation
- Reservation expiry handling
- Duplicate payment prevention
- Separate order and payment status machines
- Refund workflow

## Decision

### Order Status Machine

```
pending ──(payment verified)──▶ confirmed ──(seller ships)──▶ shipped ──(buyer delivers)──▶ delivered
   │                                                         │
   ├──(buyer cancels)──▶ cancelled                          ├──(admin refund)──▶ refunded
   └──(payment fails/expires)──▶ cancelled (by system)
```

### Payment Status Machine

```
unpaid ──(payment init)──▶ pending ──(validated)──▶ paid ──(admin refund)──▶ refunded
                    └──(fail/cancel/expire)──▶ failed
```

### Critical Design Rules

#### 1. Atomic Order Creation + Reservation (MongoDB Transaction)

```typescript
// Single transaction:
1. Find listing (status: active, sellerId ≠ buyerId)
2. Update listing: status=reserved, reservedUntil=now+15min, reservedBy=buyerId
3. Create order: status=pending, paymentStatus=unpaid, listingSnapshot
4. Create payment: status=pending
5. Notify seller
```

#### 2. Payment Initiation

- Amount ALWAYS from order.listingSnapshot.price (never from request)
- SSLCommerz init with our transactionId
- Return redirect URL to frontend

#### 3. Callback Handling (Idempotent)

```typescript
// For ALL callbacks (success, fail, cancel, IPN):
1. Find payment by transactionId
2. If payment.status === "paid": return success (idempotent)
3. If fail/cancel: handleFailure() → release reservation
4. If success: validate with SSLCommerz API
5. If valid: atomic update (payment+order+listing) in transaction
6. If invalid/already sold: flag for refund
```

#### 4. Reservation Expiry (Background Worker, NOT TTL)

```typescript
// Runs every 5 minutes:
Find listings with status=reserved AND reservedUntil < now
For each:
  Check order status
  If order.pending + payment.unpaid:
    Release listing → active
    Cancel order → cancelled (by system)
    Fail payment
    Notify buyer
  If payment.paid: LOG INCONSISTENCY, do not release
```

#### 5. Duplicate Payment Prevention

- Partial unique index: `payments.orderId` unique where `status="paid"`
- Idempotent callback check: `if (payment.status === "paid") return`
- Race condition: transaction ensures only one succeeds

#### 6. Refund Workflow

- Admin only
- Updates order + payment status to refunded
- Optionally initiates SSLCommerz refund API
- Notifies both parties

## Consequences

### Positive
- Strong consistency via MongoDB transactions
- Idempotent callbacks handle all race conditions
- Background worker for expiry (reliable, not TTL)
- Clear separation of order vs payment status
- Server-side validation prevents fraud
- Listing snapshot preserves purchase-time data

### Negative
- Complex transaction logic
- Background worker adds operational complexity
- Two status machines to track
- Must handle SSLCommerz risk levels

### Risks
- **Transaction timeout** → Keep transactions short, no external calls inside
- **Worker failure** → Idempotent, can restart; monitor with alerts
- **SSLCommerz API changes** → Version pin, integration tests
- **Race: payment success + worker** → Worker checks payment status before releasing

## Alternatives Considered

| Alternative | Rejected Because |
|-------------|------------------|
| TTL index on reservedUntil | TTL DELETES documents, doesn't update status |
| Optimistic locking only | Not strong enough for payments |
| Single status field | Order and payment have different lifecycles |
| Client-trusted amounts | Security vulnerability |

## Implementation Notes

1. **Never hold MongoDB transaction during SSLCommerz API call**
   - Validate in callback (after redirect), not during init

2. **Amount always from database**
   - Order creation: from listing.price
   - Payment init: from order.amount

3. **Listing snapshot on order**
   - Immutable record of title, price, image, condition at purchase

4. **Risk level handling**
   - High risk: flag for manual review, still process payment
   - Store risk info in payment document

5. **IPN vs Browser Callback**
   - Both idempotent, same processing logic
   - IPN returns 200 OK always (even on error) to stop retries

## Related Documents
- [Domain Workflows](06-domain-workflows.md)
- [Database Design](04-database.md)
- [Integrations](07-integrations.md)
- [Security](08-security.md)

## Approval Required
- [ ] Architecture review
- [ ] Security review
- [ ] Payment team review
- [ ] Implementation can begin