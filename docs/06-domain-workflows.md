# Bechedaw.com - Domain Workflows

## Purpose

Documents the complete business workflows including seller application, listing moderation, order lifecycle, payment lifecycle, reservation expiry, refund, and review eligibility with Mermaid state diagrams.

---

## 1. Seller Application Workflow

### State Diagram

```mermaid
stateDiagram-v2
    [*] --> VisitorRegistration
    VisitorRegistration --> SellRegistration: "Select 'I want to Sell'"
    VisitorRegistration --> BuyRegistration: "Select 'I want to Buy'"
    
    BuyRegistration --> UserActive: "role=user, active immediately"
    
    SellRegistration --> SellerPending: "role=seller, sellerStatus=pending\nAuto-create SellerApplication"
    
    UserActive --> UpgradeApplication: "Visit /become-seller\nSubmit business details + NID"
    UpgradeApplication --> UpgradePending: "Create SellerApplication\nrole=user, sellerStatus=null"
    
    SellerPending --> AdminReview: "Admin reviews at /dashboard/admin/sellers"
    UpgradePending --> AdminReview: "Admin reviews at /dashboard/admin/sellers"
    
    AdminReview --> Approved: "Admin clicks Approve"
    AdminReview --> Rejected: "Admin clicks Reject + reason"
    
    Approved --> SellerApproved: "Registration: role=seller, status=approved\nUpgrade: role=seller, status=approved\nCopy nidDocumentKey to user"
    
    Rejected --> RegistrationRejected: "Registration: role=seller, status=rejected"
    Rejected --> UpgradeRejected: "Upgrade: role=user, status=null"
    
    SellerApproved --> SellerSuspended: "Admin suspends\nsellerStatus=suspended"
    SellerApproved --> SellerBanned: "Admin bans\nisBanned=true"
    
    SellerSuspended --> SellerApproved: "Admin re-approves"
    SellerSuspended --> SellerBanned: "Admin bans"
    
    RegistrationRejected --> SellerApproved: "Admin re-approves"
    RegistrationRejected --> SellerBanned: "Admin bans"
    
    UpgradeRejected --> UpgradeApplication: "User can reapply"
    UpgradeRejected --> SellerBanned: "Admin bans"
    
    SellerBanned --> [*]: "Account locked\nAll listings removed"
```

### Registration Flow Details

#### New Seller Registration
```typescript
// Trigger: POST /api/auth/sign-up/email with role="sell"
// BetterAuth hook creates user with:
//   role: "seller"
//   sellerStatus: "pending"
//   businessName: from registration name
//   sellerApplication: minimal (businessName only, no NID)

// User lands on /dashboard/user (buyer dashboard)
// Sees "Seller Application Pending" banner
// Cannot access /dashboard/seller
```

#### Existing User Upgrade
```typescript
// Trigger: POST /api/seller-applications from /dashboard/user/become-seller
// Body: { businessName, businessDescription, nidDocumentKey }
// Creates SellerApplication with status: "pending"
// User remains role="user", sellerStatus=null

// User sees application status on /dashboard/user/become-seller
```

#### Admin Review Actions
```typescript
// Approve:
PATCH /api/seller-applications/:id/approve
// 1. Update application: status="approved", reviewedBy, reviewedAt
// 2. Update user:
//    - role: "seller"
//    - sellerStatus: "approved"
//    - businessName, businessDescription from application
//    - nidDocumentKey from application
// 3. Create notification: "seller_approved"

// Reject (Registration):
PATCH /api/seller-applications/:id/reject
// 1. Update application: status="rejected", reviewedBy, reviewedAt, rejectionReason
// 2. User stays: role="seller", sellerStatus="rejected"
// 3. Create notification: "seller_rejected"

// Reject (Upgrade):
PATCH /api/seller-applications/:id/reject
// 1. Update application: status="rejected", reviewedBy, reviewedAt, rejectionReason
// 2. User stays: role="user", sellerStatus=null
// 3. Create notification: "seller_rejected"
```

---

## 2. Listing Moderation Workflow

### State Diagram

```mermaid
stateDiagram-v2
    [*] --> Draft: "Seller creates listing"
    Draft --> Pending: "Submit for review\nPOST /api/listings"
    
    Pending --> AdminReview: "Admin at /dashboard/admin/listings"
    
    AdminReview --> Active: "Approve\nPATCH /approve"
    AdminReview --> Rejected: "Reject + reason\nPATCH /reject"
    
    Active --> Reserved: "Buyer initiates payment\nPOST /api/orders"
    Active --> Pending: "Seller edits listing\nPATCH /api/listings/:id"
    Active --> Sold: "Payment verified\n(reserved → sold)"
    Active --> Deleted: "Seller soft deletes\nDELETE /api/listings/:id"
    
    Reserved --> Active: "Payment expires/fails\n(Worker releases)"
    Reserved --> Sold: "Payment verified\nIPN/Callback success"
    
    Sold --> Deleted: "Seller soft deletes\n(preserves order history)"
    
    Rejected --> Pending: "Seller edits + resubmits\nPATCH /api/listings/:id"
    Rejected --> Deleted: "Seller gives up"
    
    Deleted --> [*]: "Hidden from all\nOrder history preserved"
```

### Status Definitions

| Status | Visible in Marketplace | Seller Can Edit | Admin Action |
|--------|------------------------|-----------------|--------------|
| `pending` | ❌ | ✅ (owner) | Approve/Reject |
| `active` | ✅ | ✅ (→ pending) | Feature/Unfeature/Reject |
| `reserved` | ❌ | ❌ | - |
| `sold` | ❌ | ❌ | - |
| `rejected` | ❌ | ✅ (→ pending) | - |
| `deleted` | ❌ | ❌ | - |

### Moderation Actions

```typescript
// Admin Approve:
PATCH /api/listings/:id/approve
// 1. Verify listing.status === "pending"
// 2. Update: status="active", approvedBy=adminId, approvedAt=now
// 3. Create notification: "listing_approved"

// Admin Reject:
PATCH /api/listings/:id/reject
// 1. Verify listing.status === "pending"
// 2. Update: status="rejected", rejectionReason=reason
// 3. Create notification: "listing_rejected"

// Admin Feature Toggle:
PATCH /api/listings/:id/feature
// 1. Toggle isFeatured
// 2. Only if status === "active"

// Seller Edit Active Listing:
PATCH /api/listings/:id (by seller)
// 1. Verify listing.sellerId === userId
// 2. If status === "active": status → "pending"
// 3. If status === "rejected": status → "pending"
// 4. If status === "pending" or "sold": reject (sold cannot edit)
```

---

## 3. Order Lifecycle

### State Diagram

```mermaid
stateDiagram-v2
    [*] --> OrderCreated: "POST /api/orders\n(buyer selects listing)"
    
    OrderCreated --> PaymentPending: "Creates order: status=pending\npaymentStatus=unpaid\nReserves listing (15 min)"
    
    PaymentPending --> PaymentProcessing: "Buyer clicks Pay\nPOST /api/payments/init\nRedirect to SSLCommerz"
    
    PaymentProcessing --> PaymentCallback: "SSLCommerz redirects back\nPOST /payments/success|fail|cancel"
    
    PaymentCallback --> PaymentVerified: "Server validates with SSLCommerz\nValidation API"
    
    PaymentVerified --> OrderConfirmed: "VALID payment:\n- payment.status=paid\n- order.status=confirmed\n- order.paymentStatus=paid\n- listing.status=sold\n- Notify seller"
    
    PaymentVerified --> PaymentFailed: "INVALID/EXPIRED:\n- payment.status=failed\n- order.status=cancelled\n- order.cancelledBy=system\n- listing.status=active\n- Notify buyer"
    
    PaymentVerified --> DuplicatePayment: "Order already paid:\n- payment.status=refunded\n- Flag for manual refund\n- Notify buyer"
    
    OrderConfirmed --> Shipped: "Seller marks shipped\nPATCH /orders/:id/ship"
    
    Shipped --> Delivered: "Buyer marks delivered\nPATCH /orders/:id/deliver"
    
    Delivered --> Reviewed: "Buyer creates review\nPOST /api/reviews"
    
    OrderConfirmed --> Cancelled: "Buyer cancels (only if pending)\nPATCH /orders/:id/cancel"
    
    Shipped --> Cancelled: "Admin refund\nPATCH /orders/:id/refund"
    
    Delivered --> Refunded: "Admin refund\nPATCH /orders/:id/refund"
    
    Cancelled --> [*]
    Refunded --> [*]
    Reviewed --> [*]
```

### Order Creation (Atomic Reservation)

```typescript
// POST /api/orders
// Body: { listingId, shippingAddress }

// MONGODB TRANSACTION:
async function createOrder(buyerId: string, listingId: ObjectId, shippingAddress) {
  const session = db.client.startSession();
  
  return await session.withTransaction(async () => {
    // 1. Find and lock listing
    const listing = await db.collection<Listing>("listings").findOneAndUpdate(
      { 
        _id: listingId, 
        status: "active",
        sellerId: { $ne: buyerId }  // Seller cannot buy own listing
      },
      { 
        $set: { 
          status: "reserved",
          reservedUntil: new Date(Date.now() + 15 * 60 * 1000), // 15 min
          reservedBy: buyerId
        }
      },
      { returnDocument: "after", session }
    );
    
    if (!listing) {
      throw new ConflictError("Listing not available or already reserved");
    }
    
    // 2. Create order with snapshot
    const order = await db.collection<Order>("orders").insertOne({
      buyerId,
      sellerId: listing.sellerId,
      listingId: listing._id,
      amount: listing.price,
      status: "pending",
      paymentStatus: "unpaid",
      shippingAddress,
      listingSnapshot: {
        title: listing.title,
        price: listing.price,
        image: listing.images[0],
        condition: listing.condition
      },
      reservedUntil: listing.reservedUntil,
      createdAt: new Date(),
      updatedAt: new Date()
    }, { session });
    
    // 3. Create payment record
    await db.collection<Payment>("payments").insertOne({
      orderId: order.insertedId,
      transactionId: generateTransactionId(), // Our internal ID
      amount: listing.price,
      method: "sslcommerz",
      status: "pending",
      gatewayResponse: {},
      createdAt: new Date(),
      updatedAt: new Date()
    }, { session });
    
    // 4. Notify seller
    await db.collection<Notification>("notifications").insertOne({
      userId: listing.sellerId,
      type: "order_placed",
      title: "New Order Received",
      message: `Order ${order.insertedId} for "${listing.title}"`,
      link: `/dashboard/seller/sales/${order.insertedId}`,
      isRead: false,
      createdAt: new Date()
    }, { session });
    
    return { orderId: order.insertedId, listing };
  });
}
```

### Order Status Transitions

| From | To | Trigger | Actor | Conditions |
|------|-----|---------|-------|------------|
| `pending` | `confirmed` | Payment verified | System (callback) | SSLCommerz validation success |
| `pending` | `cancelled` | Buyer cancels | Buyer | Only if `status === "pending"` |
| `pending` | `cancelled` | Payment timeout | System (worker) | Reservation expired, payment unpaid |
| `confirmed` | `shipped` | Seller ships | Seller | Must be seller of order |
| `shipped` | `delivered` | Buyer receives | Buyer | Must be buyer of order |
| `confirmed` | `refunded` | Admin refund | Admin | Any reason |
| `shipped` | `refunded` | Admin refund | Admin | Any reason |
| `delivered` | `refunded` | Admin refund | Admin | Any reason |

---

## 4. Payment Lifecycle

### State Diagram

```mermaid
stateDiagram-v2
    [*] --> PaymentCreated: "POST /api/orders creates payment\nstatus=pending"
    
    PaymentCreated --> PaymentInitiated: "POST /api/payments/init\nSSLCommerz session created"
    
    PaymentInitiated --> GatewayRedirect: "Redirect to SSLCommerz\nUser pays"
    
    GatewayRedirect --> BrowserCallback: "SSLCommerz redirects to\n/success|/fail|/cancel"
    
    BrowserCallback --> ServerValidation: "Server calls SSLCommerz\nValidation API"
    
    ServerValidation --> PaymentVerified: "Validation SUCCESS"
    ServerValidation --> PaymentFailed: "Validation FAIL/EXPIRED"
    
    PaymentVerified --> OrderConfirmed: "Idempotent update:\n- payment=paid\n- order=confirmed\n- listing=sold"
    
    PaymentVerified --> DuplicateDetected: "Order already paid\npayment=refunded"
    
    PaymentFailed --> OrderCancelled: "payment=failed\norder=cancelled\nlisting=active"
    
    PaymentVerified --> IPNReceived: "SSLCommerz IPN (server-to-server)\nPOST /payments/ipn"
    
    IPNReceived --> IdempotentCheck: "Already processed?\n→ Return success"
    
    IdempotentCheck --> ProcessIPN: "Process same as browser callback"
    
    OrderConfirmed --> Refunded: "Admin refund\npayment=refunded"
    
    DuplicateDetected --> ManualRefund: "Flag for admin\nInitiate SSLCommerz refund"
```

### SSLCommerz Integration Details

#### Payment Initiation
```typescript
// POST /api/payments/init
// Body: { orderId }

// 1. Verify order exists, status=pending, paymentStatus=unpaid
// 2. Call SSLCommerz init API with:
//    - amount: order.amount (in poisha)
//    - currency: "BDT"
//    - tran_id: payment.transactionId (our unique ID)
//    - success_url: ${CLIENT_URL}/payment/success
//    - fail_url: ${CLIENT_URL}/payment/fail
//    - cancel_url: ${CLIENT_URL}/payment/cancel
//    - ipn_url: ${SERVER_URL}/api/payments/ipn
//    - cus_*: buyer info from order
//    - shipping_*: from order.shippingAddress
//    - product_category: "marketplace"
//    - product_name: order.listingSnapshot.title
// 3. SSLCommerz returns: { sessionkey, GatewayPageURL }
// 4. Return GatewayPageURL to frontend for redirect
```

#### Browser Callbacks (Idempotent)

```typescript
// POST /api/payments/success
// POST /api/payments/fail
// POST /api/payments/cancel
// Body: SSLCommerz callback data (tran_id, val_id, amount, card_type, etc.)

async function handleBrowserCallback(callbackData, callbackType) {
  const { tran_id, val_id, status, amount } = callbackData;
  
  // 1. Find payment by transactionId
  const payment = await db.collection<Payment>("payments").findOne({ 
    transactionId: tran_id 
  });
  
  if (!payment) throw new NotFoundError("Payment not found");
  
  // 2. IDEMPOTENCY: If already paid, return success
  if (payment.status === "paid") {
    return { success: true, message: "Already processed" };
  }
  
  // 3. If fail/cancel: update and release
  if (callbackType !== "success") {
    await handlePaymentFailure(payment, callbackData, callbackType);
    return { success: true };
  }
  
  // 4. SUCCESS: Validate with SSLCommerz
  const validation = await sslcommerzClient.validatePayment(val_id);
  
  if (validation.status !== "VALID" || validation.amount !== amount) {
    await handlePaymentFailure(payment, callbackData, "validation_failed");
    return { success: false };
  }
  
  // 5. Check risk level
  if (validation.risk_level === "high") {
    // Flag for manual review, but still process
    await db.collection("payments").updateOne(
      { _id: payment._id },
      { $set: { riskLevel: "high", riskTitle: validation.risk_title } }
    );
  }
  
  // 6. ATOMIC UPDATE (MongoDB transaction)
  const session = db.client.startSession();
  await session.withTransaction(async () => {
    // Update payment
    await db.collection("payments").updateOne(
      { _id: payment._id },
      { 
        $set: { 
          status: "paid",
          gatewayResponse: callbackData,
          validatedAt: new Date(),
          updatedAt: new Date()
        }
      },
      { session }
    );
    
    // Update order: only if still pending/unpaid
    const order = await db.collection("orders").findOneAndUpdate(
      { 
        _id: payment.orderId, 
        status: "pending", 
        paymentStatus: "unpaid",
        reservedBy: { $exists: true } // Ensure still reserved
      },
      { 
        $set: { 
          status: "confirmed",
          paymentStatus: "paid",
          updatedAt: new Date()
        },
        $unset: { reservedUntil: "", reservedBy: "" }
      },
      { returnDocument: "after", session }
    );
    
    if (!order) {
      // Order already processed (duplicate callback or race)
      // Flag payment for refund
      await db.collection("payments").updateOne(
        { _id: payment._id },
        { $set: { status: "refunded", updatedAt: new Date() } },
        { session }
      );
      throw new ConflictError("Order already confirmed, payment refunded");
    }
    
    // Update listing: reserved → sold
    await db.collection("listings").updateOne(
      { _id: order.listingId, status: "reserved" },
      { 
        $set: { status: "sold", updatedAt: new Date() },
        $unset: { reservedUntil: "", reservedBy: "" }
      },
      { session }
    );
    
    // Notify seller
    await db.collection("notifications").insertOne({
      userId: order.sellerId,
      type: "payment_success",
      title: "Payment Received",
      message: `Payment for order ${order._id} confirmed`,
      link: `/dashboard/seller/sales/${order._id}`,
      isRead: false,
      createdAt: new Date()
    }, { session });
    
    // Notify buyer
    await db.collection("notifications").insertOne({
      userId: order.buyerId,
      type: "payment_success",
      title: "Payment Successful",
      message: `Your payment for "${order.listingSnapshot.title}" was confirmed`,
      link: `/dashboard/user/orders/${order._id}`,
      isRead: false,
      createdAt: new Date()
    }, { session });
  });
}
```

#### IPN Handler (Server-to-Server)

```typescript
// POST /api/payments/ipn
// SSLCommerz sends POST directly to this endpoint

async function handleIPN(ipnData) {
  // Same idempotent logic as browser callback
  // But runs asynchronously, no redirect
  // Must return 200 OK to SSLCommerz
  
  try {
    await handleBrowserCallback(ipnData, "ipn");
    return { success: true };
  } catch (err) {
    // Log but return 200 to prevent SSLCommerz retries
    console.error("IPN processing error:", err);
    return { success: true };
  }
}
```

---

## 5. Reservation Expiry (Background Worker)

### Worker Logic (Runs Every 5 Minutes)

```typescript
// CRON: */5 * * * *

async function processExpiredReservations() {
  const now = new Date();
  
  // Find listings with expired reservations
  const expiredListings = await db.collection<Listing>("listings").find({
    status: "reserved",
    reservedUntil: { $lt: now }
  }).toArray();
  
  for (const listing of expiredListings) {
    const session = db.client.startSession();
    
    await session.withTransaction(async () => {
      // Find associated pending order
      const order = await db.collection<Order>("orders").findOne({
        listingId: listing._id,
        status: "pending",
        paymentStatus: "unpaid"
      }, { session });
      
      if (!order) {
        // No pending order - just release listing
        await releaseListing(listing, session);
        return;
      }
      
      // Check payment status
      const payment = await db.collection<Payment>("payments").findOne(
        { orderId: order._id },
        { session }
      );
      
      // If payment is PAID, do NOT release - this is an inconsistency
      if (payment && payment.status === "paid") {
        console.error(`INCONSISTENCY: Order ${order._id} paid but listing ${listing._id} still reserved`);
        // Alert admin, do not auto-release
        return;
      }
      
      // Release listing back to active
      await releaseListing(listing, session);
      
      // Cancel order
      await db.collection("orders").updateOne(
        { _id: order._id },
        { 
          $set: { 
            status: "cancelled",
            paymentStatus: "failed",
            cancelledAt: new Date(),
            cancelledBy: "system",
            updatedAt: new Date()
          }
        },
        { session }
      );
      
      // Update payment if exists
      if (payment) {
        await db.collection("payments").updateOne(
          { _id: payment._id },
          { $set: { status: "failed", updatedAt: new Date() } },
          { session }
        );
      }
      
      // Notify buyer
      await db.collection("notifications").insertOne({
        userId: order.buyerId,
        type: "order_cancelled",
        title: "Order Cancelled - Payment Timeout",
        message: `Your order for "${listing.title}" was cancelled due to payment timeout.`,
        link: `/dashboard/user/orders/${order._id}`,
        isRead: false,
        createdAt: new Date()
      }, { session });
    });
  }
}

async function releaseListing(listing: Listing, session: ClientSession) {
  await db.collection("listings").updateOne(
    { _id: listing._id },
    { 
      $set: { status: "active", updatedAt: new Date() },
      $unset: { reservedUntil: "", reservedBy: "" }
    },
    { session }
  );
}
```

### Key Rules

1. **NEVER use TTL index** - TTL deletes documents, doesn't update status
2. **Worker is idempotent** - Safe to run multiple times
3. **Only releases** `pending`/`unpaid` orders
4. **Never releases** if payment is `paid` (logs inconsistency)
5. **Uses transactions** for consistency
6. **Notifies buyer** of cancellation

---

## 6. Refund Workflow

### Admin-Initiated Refund

```typescript
// PATCH /api/orders/:id/refund (Admin only)

async function processRefund(orderId: ObjectId, adminId: string, reason: string) {
  const session = db.client.startSession();
  
  await session.withTransaction(async () => {
    const order = await db.collection<Order>("orders").findOne(
      { _id: orderId },
      { session }
    );
    
    if (!order) throw new NotFoundError("Order not found");
    if (order.paymentStatus !== "paid") throw new BadRequestError("Order not paid");
    if (order.status === "refunded") throw new ConflictError("Already refunded");
    
    // 1. Update order
    await db.collection("orders").updateOne(
      { _id: orderId },
      { 
        $set: { 
          status: "refunded",
          paymentStatus: "refunded",
          refundedAt: new Date(),
          refundReason: reason,
          updatedAt: new Date()
        }
      },
      { session }
    );
    
    // 2. Update payment
    await db.collection("payments").updateOne(
      { orderId },
      { $set: { status: "refunded", updatedAt: new Date() } },
      { session }
    );
    
    // 3. If listing sold, revert to active (optional - depends on business rule)
    // Usually: listing stays sold, seller keeps item, buyer gets money back
    // If listing should be relisted:
    // await db.collection("listings").updateOne(
    //   { _id: order.listingId, status: "sold" },
    //   { $set: { status: "active", updatedAt: new Date() } },
    //   { session }
    // );
    
    // 4. Notify buyer and seller
    await Promise.all([
      db.collection("notifications").insertOne({
        userId: order.buyerId,
        type: "refund_initiated",
        title: "Refund Processed",
        message: `Your order ${orderId} has been refunded: ${reason}`,
        link: `/dashboard/user/orders/${orderId}`,
        isRead: false,
        createdAt: new Date()
      }, { session }),
      db.collection("notifications").insertOne({
        userId: order.sellerId,
        type: "refund_initiated",
        title: "Order Refunded",
        message: `Order ${orderId} has been refunded by admin: ${reason}`,
        link: `/dashboard/seller/sales/${orderId}`,
        isRead: false,
        createdAt: new Date()
      }, { session })
    ]);
  });
}
```

### SSLCommerz Refund API (If Needed)

```typescript
// For actual gateway refund (if business requires)
async function initiateGatewayRefund(paymentId: ObjectId) {
  const payment = await db.collection<Payment>("payments").findOne({ _id: paymentId });
  if (!payment) throw new NotFoundError("Payment not found");
  
  // Call SSLCommerz refund API
  // Requires: refund_amount, refund_remarks, tran_id, etc.
  const refundResult = await sslcommerzClient.initiateRefund({
    tran_id: payment.transactionId,
    refund_amount: payment.amount,
    refund_remarks: "Admin refund",
  });
  
  // Update payment with refund reference
  await db.collection("payments").updateOne(
    { _id: paymentId },
    { $set: { gatewayRefundRef: refundResult.refund_ref_id } }
  );
}
```

---

## 7. Review Eligibility

### Rules

| Condition | Can Review |
|-----------|------------|
| Order status = `delivered` | ✅ |
| Order status ≠ `delivered` | ❌ |
| Buyer is order.buyerId | ✅ |
| Buyer ≠ order.buyerId | ❌ |
| Review already exists for orderId | ❌ (unique constraint) |
| Order status = `refunded` | ❌ |
| Order status = `cancelled` | ❌ |

### Review Creation

```typescript
// POST /api/reviews
// Body: { orderId, rating, comment }

// 1. Verify order exists
// 2. Verify order.status === "delivered"
// 3. Verify requester is order.buyerId
// 4. Verify no existing review for orderId (unique index)
// 5. Create review
// 6. Update seller's average rating (optional: computed on read via aggregation)
// 7. Notify seller: "review_received"
```

---

## 8. Notification Events

| Event | Type | Recipient | Trigger |
|-------|------|-----------|---------|
| Listing approved | `listing_approved` | Seller | Admin approves listing |
| Listing rejected | `listing_rejected` | Seller | Admin rejects listing |
| Seller approved | `seller_approved` | User | Admin approves application |
| Seller rejected | `seller_rejected` | User | Admin rejects application |
| Order placed | `order_placed` | Seller | Buyer creates order |
| Payment success | `payment_success` | Buyer + Seller | Payment verified |
| Order shipped | `order_shipped` | Buyer | Seller marks shipped |
| Order delivered | `order_delivered` | Seller | Buyer marks delivered |
| Review received | `review_received` | Seller | Buyer creates review |
| Order cancelled | `order_cancelled` | Buyer | System/Buyer cancels |
| Refund initiated | `refund_initiated` | Buyer + Seller | Admin refunds |

---

## Related Documents

- [Architecture](02-architecture.md)
- [Database Design](04-database.md)
- [Authentication & RBAC](05-authentication-rbac.md)
- [Integrations](07-integrations.md)
- [Security](08-security.md)