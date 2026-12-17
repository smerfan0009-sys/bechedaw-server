# Bechedaw.com - Database Design

## Purpose

Defines all MongoDB collections, document schemas, field types, references, ID strategy, indexes, unique constraints, reservation handling, and aggregation requirements.

---

## Collection Overview

| Collection | Managed By | Purpose |
|------------|------------|---------|
| `users` | BetterAuth + App | All platform accounts (admin, user, seller) |
| `sessions` | BetterAuth | Session tokens |
| `accounts` | BetterAuth | OAuth accounts, password hashes |
| `verifications` | BetterAuth | Email verification tokens |
| `jwks` | BetterAuth | JSON Web Key Set for JWT verification |
| `categories` | App | Product categories |
| `listings` | App | Product listings by sellers |
| `orders` | App | Purchase orders |
| `payments` | App | Payment transactions |
| `reviews` | App | Buyer reviews |
| `sellerApplications` | App | Seller upgrade applications |
| `notifications` | App | User notifications |

---

## BetterAuth Collections (Managed by BetterAuth)

### `users` (BetterAuth `user` model mapped to `users`)

BetterAuth manages this collection. We extend it with application fields via `additionalFields`.

```typescript
// BetterAuth user document (managed by BetterAuth)
interface BetterAuthUser {
  _id: string;                    // BetterAuth ID (string, not ObjectId by default)
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;           // Mapped to profileImage
  createdAt: Date;
  updatedAt: Date;
  
  // BetterAuth relations (populated via adapter)
  // accounts: Account[]
  // sessions: Session[]
  // verifications: Verification[]
}

// Application fields (stored in same document via additionalFields)
interface UserAppFields {
  role: 'admin' | 'user' | 'seller';
  sellerStatus: 'pending' | 'approved' | 'rejected' | 'suspended' | null;
  businessName: string | null;
  businessDescription: string | null;
  nidDocumentKey: string | null;   // Private storage object key (NOT URL)
  phone: string | null;
  address: string | null;
  isBanned: boolean;
  wishlist: string[];              // Array of listing IDs (BetterAuth IDs as strings)
}

// Combined user document
interface User extends BetterAuthUser, UserAppFields {}
```

**Important ID Strategy Notes:**
- BetterAuth uses **string IDs** by default (not MongoDB ObjectId)
- All references to users in application collections use **string** type
- `payload.sub` from JWT is a string - do NOT wrap in `new ObjectId()`
- When querying by user ID: `{ userId: "better-auth-string-id" }`

### `sessions` (BetterAuth managed)
```typescript
interface Session {
  _id: string;
  userId: string;                 // References users._id
  token: string;                  // Session token
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
  updatedAt: Date;
}
```

### `accounts` (BetterAuth managed)
```typescript
interface Account {
  _id: string;
  userId: string;                 // References users._id
  accountId: string;              // Provider-specific ID
  providerId: string;             // "email", "google", etc.
  password?: string;              // Hashed password (for email provider)
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}
```

### `verifications` (BetterAuth managed)
```typescript
interface Verification {
  _id: string;
  identifier: string;             // Email or phone
  value: string;                  // Verification code
  expiresAt: Date;
  createdAt: Date;
}
```

### `jwks` (BetterAuth managed)
```typescript
interface JWKS {
  _id: string;
  keys: JsonWebKey[];             // Public keys for JWT verification
  createdAt: Date;
}
```

---

## Application Collections

### `categories`

```typescript
interface Category {
  _id: ObjectId;                  // MongoDB ObjectId
  name: string;
  description: string | null;
  image: string | null;           // ImgBB URL
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
```

**Indexes:**
```javascript
db.categories.createIndex({ name: 1 }, { unique: true });
db.categories.createIndex({ isActive: 1 });
```

### `listings`

```typescript
interface Listing {
  _id: ObjectId;
  title: string;
  description: string;
  images: string[];               // ImgBB URLs
  price: number;                  // In smallest currency unit (poisha for BDT)
  categoryId: ObjectId;           // References categories._id
  condition: 'new' | 'like-new' | 'used' | 'refurbished';
  location: string;               // City/area (e.g., "Dhaka, Gulshan")
  sellerId: string;               // References users._id (BetterAuth string ID)
  status: 'pending' | 'active' | 'rejected' | 'reserved' | 'sold';
  isFeatured: boolean;
  views: number;
  approvedBy: string | null;      // Admin user ID (BetterAuth string)
  approvedAt: Date | null;
  rejectionReason: string | null;
  reservedUntil: Date | null;     // Reservation expiry timestamp
  reservedBy: string | null;      // Buyer user ID (BetterAuth string)
  deletedAt: Date | null;         // Soft delete timestamp
  createdAt: Date;
  updatedAt: Date;
}
```

**Indexes:**
```javascript
// Query indexes
db.listings.createIndex({ status: 1, categoryId: 1, price: 1 });
db.listings.createIndex({ status: 1, isFeatured: 1, createdAt: -1 });
db.listings.createIndex({ sellerId: 1, status: 1 });
db.listings.createIndex({ reservedUntil: 1 });  // For reservation worker (NOT TTL)

// Text search
db.listings.createIndex({ title: "text", description: "text" });

// Compound for common queries
db.listings.createIndex({ status: 1, categoryId: 1, createdAt: -1 });
db.listings.createIndex({ status: 1, location: 1 });
```

**Status Transitions:**
```
pending ──(admin approve)──▶ active ──(buyer reserve)──▶ reserved ──(payment success)──▶ sold
   │                                                        │
   └──(admin reject)──▶ rejected                          └──(expiry/fail)──▶ active
```

**Important Rules:**
- Only `active` listings appear in public marketplace
- `reserved` has 15-minute expiry (handled by background worker, NOT TTL index)
- Editing `active` listing → `pending` (requires re-approval)
- `sold` listings are immutable; soft delete only via `deletedAt`
- `rejected` listings can be edited and resubmitted (→ `pending`)

### `orders`

```typescript
interface Order {
  _id: ObjectId;
  buyerId: string;                // References users._id (BetterAuth string ID)
  sellerId: string;               // References users._id (BetterAuth string ID)
  listingId: ObjectId;            // References listings._id
  amount: number;                 // Final amount at purchase time (poisha)
  status: 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled' | 'refunded';
  paymentStatus: 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
  shippingAddress: {
    name: string;
    phone: string;
    address: string;
    city: string;
  };
  listingSnapshot: {              // Immutable at order creation
    title: string;
    price: number;
    image: string;
    condition: string;
  };
  reservedUntil: Date | null;     // Mirrors listing.reservedUntil at creation
  cancelledAt: Date | null;
  cancelledBy: 'buyer' | 'seller' | 'admin' | 'system' | null;
  shippedAt: Date | null;
  deliveredAt: Date | null;
  refundedAt: Date | null;
  refundReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}
```

**Indexes:**
```javascript
db.orders.createIndex({ buyerId: 1, createdAt: -1 });
db.orders.createIndex({ sellerId: 1, createdAt: -1 });
db.orders.createIndex({ listingId: 1 });
db.orders.createIndex({ status: 1, paymentStatus: 1 });
db.orders.createIndex({ createdAt: -1 });
```

**Status Transitions:**
```
pending ──(payment verified)──▶ confirmed ──(seller ships)──▶ shipped ──(buyer delivers)──▶ delivered
   │                                                         │
   ├──(buyer cancels)──▶ cancelled                          ├──(admin refund)──▶ refunded
   └──(payment fails/expires)──▶ cancelled (by system)
```

**Important Rules:**
- Created as `pending` / `unpaid` with listing reservation
- Amount ALWAYS from database (listing.price at reservation time)
- `listingSnapshot` preserves listing info at purchase time
- Seller cannot buy own listing
- Buyer can cancel ONLY while `status === 'pending'`
- Only buyer can mark `delivered` (seller can mark `shipped`)
- Refund is admin-only action

### `payments`

```typescript
interface Payment {
  _id: ObjectId;
  orderId: ObjectId;              // References orders._id
  transactionId: string;          // Unique gateway transaction ID (SSLCommerz tran_id)
  amount: number;                 // In poisha
  method: 'sslcommerz';
  status: 'pending' | 'paid' | 'failed' | 'refunded';
  gatewayResponse: Record<string, unknown>;  // Raw callback data from SSLCommerz
  validatedAt: Date | null;       // Server-side validation timestamp
  ipnReceivedAt: Date | null;     // IPN callback timestamp
  riskLevel?: 'low' | 'medium' | 'high';     // SSLCommerz risk status
  riskTitle?: string;             // SSLCommerz risk title
  createdAt: Date;
  updatedAt: Date;
}
```

**Indexes:**
```javascript
db.payments.createIndex({ orderId: 1 }, { 
  unique: true, 
  partialFilterExpression: { status: "paid" } 
});
db.payments.createIndex({ transactionId: 1 }, { unique: true });
db.payments.createIndex({ createdAt: -1 });
```

**Important Rules:**
- One payment per order (enforced by partial unique index on paid status)
- `transactionId` from SSLCommerz must be unique
- Status updated ONLY after server-side validation
- `riskLevel` from SSLCommerz: high-risk transactions require manual review
- IPN and browser callbacks both handled idempotently

### `reviews`

```typescript
interface Review {
  _id: ObjectId;
  orderId: ObjectId;              // References orders._id (unique per order)
  reviewerId: string;             // Buyer user ID (BetterAuth string)
  sellerId: string;               // Seller user ID (BetterAuth string)
  listingId: ObjectId;            // References listings._id
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string | null;
  createdAt: Date;
  updatedAt: Date;
}
```

**Indexes:**
```javascript
db.reviews.createIndex({ orderId: 1 }, { unique: true });
db.reviews.createIndex({ sellerId: 1, createdAt: -1 });
db.reviews.createIndex({ listingId: 1 });
```

**Important Rules:**
- Only buyer of a `delivered` order can review
- One review per order (unique index on `orderId`)
- Public seller reviews: `GET /api/reviews/seller/:sellerId`
- Testimonials for homepage: `GET /api/reviews/testimonials` (high-rated, recent)

### `sellerApplications`

```typescript
interface SellerApplication {
  _id: ObjectId;
  userId: string;                 // References users._id (BetterAuth string)
  businessName: string;
  businessDescription: string | null;
  nidDocumentKey: string;         // Private storage object key (NOT URL)
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy: string | null;      // Admin user ID (BetterAuth string)
  reviewedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}
```

**Indexes:**
```javascript
db.sellerApplications.createIndex({ userId: 1 }, { 
  unique: true, 
  partialFilterExpression: { status: "pending" } 
});
db.sellerApplications.createIndex({ status: 1 });
db.sellerApplications.createIndex({ createdAt: -1 });
```

**Important Rules:**
- Created automatically on "Sell" registration (minimal info)
- Created via upgrade flow with full details + NID document
- Admin approve: `user.role = 'seller'`, `user.sellerStatus = 'approved'`, `user.nidDocumentKey = app.nidDocumentKey`
- Admin reject (registration): `user.role = 'seller'`, `user.sellerStatus = 'rejected'`
- Admin reject (upgrade): `user.role` unchanged (stays `user`), `user.sellerStatus = null`

### `notifications`

```typescript
interface Notification {
  _id: ObjectId;
  userId: string;                 // Recipient user ID (BetterAuth string)
  type: 'listing_approved' | 'listing_rejected' | 'seller_approved' | 'seller_rejected' 
       | 'order_placed' | 'payment_success' | 'order_shipped' | 'order_delivered' 
       | 'review_received' | 'order_cancelled' | 'refund_initiated';
  title: string;
  message: string;
  link: string | null;            // Deep link to relevant page (e.g., "/dashboard/seller/listings/abc123")
  isRead: boolean;
  createdAt: Date;
}
```

**Indexes:**
```javascript
db.notifications.createIndex({ userId: 1, isRead: 1, createdAt: -1 });
db.notifications.createIndex({ createdAt: -1 });
```

---

## ID Strategy Summary

| Collection | ID Type | Referenced By |
|------------|---------|---------------|
| `users` | String (BetterAuth) | All app collections via string |
| `categories` | ObjectId | `listings.categoryId` |
| `listings` | ObjectId | `orders.listingId`, `reviews.listingId`, `users.wishlist` |
| `orders` | ObjectId | `payments.orderId`, `reviews.orderId` |
| `payments` | ObjectId | - |
| `reviews` | ObjectId | - |
| `sellerApplications` | ObjectId | - |
| `notifications` | ObjectId | - |

**Critical Rules:**
1. **Never** convert `payload.sub` (JWT subject) to `ObjectId` - it's a BetterAuth string ID
2. **Always** use string type for user references in application collections
3. **Use ObjectId** for all non-user entity references (categories, listings, orders, payments, reviews)
4. **Wishlist** stores listing IDs as strings (since listings use ObjectId, store as stringified ObjectId)

---

## Reservation Handling

### ❌ DO NOT USE TTL Index

**MongoDB TTL indexes DELETE documents** - they do not update status fields.

### ✅ Background Reservation Worker

```typescript
// Runs every 5 minutes via cron or setInterval
async function processExpiredReservations() {
  const now = new Date();
  
  // Find listings with expired reservations
  const expiredListings = await db.collection<Listing>('listings').find({
    status: 'reserved',
    reservedUntil: { $lt: now }
  }).toArray();
  
  for (const listing of expiredListings) {
    const session = db.client.startSession();
    await session.withTransaction(async () => {
      // Find associated pending order
      const order = await db.collection<Order>('orders').findOne({
        listingId: listing._id,
        status: 'pending',
        paymentStatus: 'unpaid'
      }, { session });
      
      if (!order) {
        // No pending order - just release listing
        await releaseListing(listing, session);
        return;
      }
      
      // Check payment status
      const payment = await db.collection<Payment>('payments').findOne(
        { orderId: order._id },
        { session }
      );
      
      // If payment is PAID, do NOT release - this is an inconsistency
      if (payment && payment.status === 'paid') {
        console.error(`INCONSISTENCY: Order ${order._id} paid but listing ${listing._id} still reserved`);
        // Alert admin, do not auto-release
        return;
      }
      
      // Release listing back to active
      await releaseListing(listing, session);
      
      // Cancel order
      await db.collection('orders').updateOne(
        { _id: order._id },
        { 
          $set: { 
            status: 'cancelled',
            paymentStatus: 'failed',
            cancelledAt: new Date(),
            cancelledBy: 'system',
            updatedAt: new Date()
          }
        },
        { session }
      );
      
      // Update payment if exists
      if (payment) {
        await db.collection('payments').updateOne(
          { _id: payment._id },
          { $set: { status: 'failed', updatedAt: new Date() } },
          { session }
        );
      }
      
      // Notify buyer
      await db.collection('notifications').insertOne({
        userId: order.buyerId,
        type: 'order_cancelled',
        title: 'Order Cancelled - Payment Timeout',
        message: `Your order for "${listing.title}" was cancelled due to payment timeout.`,
        link: `/dashboard/user/orders/${order._id}`,
        isRead: false,
        createdAt: new Date()
      }, { session });
    });
  }
}

async function releaseListing(listing: Listing, session: ClientSession) {
  await db.collection('listings').updateOne(
    { _id: listing._id },
    { 
      $set: { status: 'active', updatedAt: new Date() },
      $unset: { reservedUntil: "", reservedBy: "" }
    },
    { session }
  );
}
```

**Worker Requirements:**
- Idempotent: safe to run multiple times
- Uses MongoDB transactions for consistency
- Only releases reservations with `pending`/`unpaid` orders
- Never releases if payment is `paid`
- Logs inconsistencies for manual review
- Runs every 5 minutes (configurable)

---

## Aggregation Pipeline Requirements

### User Dashboard Stats (`GET /api/stats/user`)

```typescript
// Total orders placed
// Total amount spent
// Wishlist count
// Recent orders (5)
// Recent reviews (5)

const userStatsPipeline = [
  // Match user's orders
  { $match: { buyerId: userId } },
  // Order stats
  { $group: {
    _id: null,
    totalOrders: { $sum: 1 },
    totalSpent: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] } },
    recentOrders: { $push: '$$ROOT' }
  }},
  // Limit recent
  { $project: {
    totalOrders: 1,
    totalSpent: 1,
    recentOrders: { $slice: ['$recentOrders', 5] }
  }}
];
```

### Seller Dashboard Stats (`GET /api/stats/seller`)

```typescript
// Total listings (active, pending, sold)
// Total orders received
// Total sales revenue
// Pending shipments
// Recent orders (5)
// Monthly revenue trend (12 months)
// Listing status distribution
// Popular categories

const sellerStatsPipelines = {
  listings: [
    { $match: { sellerId: userId } },
    { $group: {
      _id: '$status',
      count: { $sum: 1 }
    }}
  ],
  orders: [
    { $match: { sellerId: userId } },
    { $group: {
      _id: null,
      totalOrders: { $sum: 1 },
      totalRevenue: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] } },
      pendingShipments: { $sum: { $cond: [{ $eq: ['$status', 'confirmed'] }, 1, 0] } },
      recentOrders: { $push: '$$ROOT' }
    }},
    { $project: { recentOrders: { $slice: ['$recentOrders', 5] } } }
  ],
  monthlyRevenue: [
    { $match: { sellerId: userId, paymentStatus: 'paid', createdAt: { $gte: oneYearAgo } } },
    { $group: {
      _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
      revenue: { $sum: '$amount' },
      orders: { $sum: 1 }
    }},
    { $sort: { _id: 1 } }
  ],
  categoryDistribution: [
    { $match: { sellerId: userId } },
    { $lookup: { from: 'categories', localField: 'categoryId', foreignField: '_id', as: 'category' }},
    { $unwind: '$category' },
    { $group: { _id: '$category.name', count: { $sum: 1 } }},
    { $sort: { count: -1 }}
  ]
};
```

### Admin Dashboard Stats (`GET /api/stats/admin`)

```typescript
// Total users
// Total sellers (pending + approved)
// Total listings (active, pending, sold)
// Total orders
// Total revenue
// Monthly listing trends
// Monthly order trends
// Monthly revenue trends
// Pending seller applications
// Seller approval trends

const adminStatsPipelines = {
  users: [
    { $group: { _id: '$role', count: { $sum: 1 } } }
  ],
  sellers: [
    { $match: { role: 'seller' } },
    { $group: { _id: '$sellerStatus', count: { $sum: 1 } } }
  ],
  listings: [
    { $group: { _id: '$status', count: { $sum: 1 } } }
  ],
  orders: [
    { $group: { 
      _id: null,
      totalOrders: { $sum: 1 },
      totalRevenue: { $sum: { $cond: [{ $eq: ['$paymentStatus', 'paid'] }, '$amount', 0] } }
    }}
  ],
  monthlyListings: [
    { $match: { createdAt: { $gte: oneYearAgo } } },
    { $group: {
      _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
      count: { $sum: 1 }
    }},
    { $sort: { _id: 1 } }
  ],
  monthlyOrders: [
    { $match: { createdAt: { $gte: oneYearAgo } } },
    $group: {
      _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
      count: { $sum: 1 }
    }},
    { $sort: { _id: 1 } }
  ],
  monthlyRevenue: [
    { $match: { paymentStatus: 'paid', createdAt: { $gte: oneYearAgo } } },
    { $group: {
      _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
      revenue: { $sum: '$amount' }
    }},
    { $sort: { _id: 1 } }
  ],
  sellerApplications: [
    { $group: { _id: '$status', count: { $sum: 1 } } }
  ],
  approvalTrends: [
    { $match: { status: { $in: ['approved', 'rejected'] }, reviewedAt: { $gte: oneYearAgo } } },
    { $group: {
      _id: { 
        month: { $dateToString: { format: '%Y-%m', date: '$reviewedAt' } },
        status: '$status'
      }},
      count: { $sum: 1 }
    }},
    { $sort: { '_id.month': 1 } }
  ]
};
```

---

## Unique Constraints Summary

| Collection | Constraint | Purpose |
|------------|------------|---------|
| `users` | `email` unique | Prevent duplicate accounts |
| `users` | `wishlist` items unique per user | Prevent duplicate wishlist entries (application-level) |
| `categories` | `name` unique | Prevent duplicate categories |
| `listings` | None (soft delete) | - |
| `orders` | None | - |
| `payments` | `transactionId` unique | Prevent duplicate gateway transactions |
| `payments` | `orderId` unique (partial: paid) | Prevent multiple paid payments per order |
| `reviews` | `orderId` unique | One review per order |
| `sellerApplications` | `userId` unique (partial: pending) | One pending application per user |

---

## Document Relationships

```
User (BetterAuth string ID)
├── 1:N → Listing (sellerId: string)
├── 1:N → Order (buyerId: string, sellerId: string)
├── 1:N → Review (reviewerId: string, sellerId: string)
├── 1:N → Notification (userId: string)
├── 1:1 → SellerApplication (userId: string)
└── N:M → Wishlist (listingIds: string[])

Category (ObjectId)
└── 1:N → Listing (categoryId: ObjectId)

Listing (ObjectId)
├── N:1 → Category (categoryId)
├── N:1 → User/Seller (sellerId: string)
├── 1:1 → Order (when sold)
└── 1:N → Review (listingId: ObjectId)

Order (ObjectId)
├── N:1 → User/Buyer (buyerId: string)
├── N:1 → User/Seller (sellerId: string)
├── N:1 → Listing (listingId: ObjectId)
├── 1:1 → Payment (orderId: ObjectId)
└── 1:1 → Review (orderId: ObjectId)

Payment (ObjectId)
└── N:1 → Order (orderId: ObjectId)

Review (ObjectId)
├── N:1 → Order (orderId: ObjectId)
├── N:1 → User/Buyer (reviewerId: string)
├── N:1 → User/Seller (sellerId: string)
└── N:1 → Listing (listingId: ObjectId)

SellerApplication (ObjectId)
└── N:1 → User (userId: string)

Notification (ObjectId)
└── N:1 → User (userId: string)
```

---

## Migration & Seeding

### Required Indexes Creation Order

```typescript
// scripts/create-indexes.ts
async function createIndexes(db: Db) {
  // 1. Users (BetterAuth creates its own)
  // 2. Categories
  await db.collection('categories').createIndex({ name: 1 }, { unique: true });
  await db.collection('categories').createIndex({ isActive: 1 });
  
  // 3. Listings
  await db.collection('listings').createIndex({ status: 1, categoryId: 1, price: 1 });
  await db.collection('listings').createIndex({ status: 1, isFeatured: 1, createdAt: -1 });
  await db.collection('listings').createIndex({ sellerId: 1, status: 1 });
  await db.collection('listings').createIndex({ reservedUntil: 1 });
  await db.collection('listings').createIndex({ title: "text", description: "text" });
  
  // 4. Orders
  await db.collection('orders').createIndex({ buyerId: 1, createdAt: -1 });
  await db.collection('orders').createIndex({ sellerId: 1, createdAt: -1 });
  await db.collection('orders').createIndex({ listingId: 1 });
  await db.collection('orders').createIndex({ status: 1, paymentStatus: 1 });
  
  // 5. Payments
  await db.collection('payments').createIndex({ orderId: 1 }, { 
    unique: true, partialFilterExpression: { status: "paid" } 
  });
  await db.collection('payments').createIndex({ transactionId: 1 }, { unique: true });
  
  // 6. Reviews
  await db.collection('reviews').createIndex({ orderId: 1 }, { unique: true });
  await db.collection('reviews').createIndex({ sellerId: 1, createdAt: -1 });
  
  // 7. Seller Applications
  await db.collection('sellerApplications').createIndex({ userId: 1 }, { 
    unique: true, partialFilterExpression: { status: "pending" } 
  });
  await db.collection('sellerApplications').createIndex({ status: 1 });
  
  // 8. Notifications
  await db.collection('notifications').createIndex({ userId: 1, isRead: 1, createdAt: -1 });
}
```

### Seed Scripts (Idempotent)

```typescript
// scripts/seed-admin.ts
async function seedAdmin(db: Db, auth: BetterAuth) {
  const adminEmail = process.env.ADMIN_EMAIL!;
  const existing = await db.collection('users').findOne({ email: adminEmail });
  if (existing) return;
  
  await auth.api.signUpEmail({
    body: { email: adminEmail, password: process.env.ADMIN_PASSWORD!, name: 'Admin' },
    // Set role via additional fields after creation
  });
  
  // Update role to admin (BetterAuth doesn't support role in signUp)
  await db.collection('users').updateOne(
    { email: adminEmail },
    { $set: { role: 'admin', sellerStatus: null, isBanned: false } }
  );
}

// scripts/seed-categories.ts
async function seedCategories(db: Db) {
  const categories = [
    { name: 'Electronics', description: 'Phones, laptops, gadgets', isActive: true },
    { name: 'Furniture', description: 'Home and office furniture', isActive: true },
    { name: 'Vehicles', description: 'Cars, motorcycles, bicycles', isActive: true },
    { name: 'Books', description: 'New and used books', isActive: true },
    { name: 'Fashion', description: 'Clothing, shoes, accessories', isActive: true },
    { name: 'Home Appliances', description: 'Kitchen and home appliances', isActive: true },
  ];
  
  for (const cat of categories) {
    await db.collection('categories').updateOne(
      { name: cat.name },
      { $setOnInsert: { ...cat, createdAt: new Date(), updatedAt: new Date() } },
      { upsert: true }
    );
  }
}
```

---

## Related Documents

- [Architecture](02-architecture.md)
- [Authentication & RBAC](05-authentication-rbac.md)
- [Domain Workflows](06-domain-workflows.md)
- [Security](08-security.md)