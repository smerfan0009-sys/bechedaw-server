# Bechedaw.com - Testing Strategy

## Purpose

Defines the complete testing strategy: unit tests, integration tests, client E2E tests, critical business scenarios, and acceptance criteria.

---

## Test Pyramid

```
                    ┌─────────────┐
                    │   E2E       │  ← Few, high confidence
                    │  (Client)   │
               ┌────┴────────────┴────┐
               │    Integration       │  ← Medium, API + DB
               │   (Server)           │
         ┌─────┴──────────────────────┴─────┐
         │         Unit                     │  ← Many, fast, isolated
         │    (Server + Client)             │
         └──────────────────────────────────┘
```

---

## Server Testing (bechedaw-server)

### Unit Tests (`tests/unit/`)

**Target**: Individual functions, services, utilities
**Dependencies**: Mocked (database, external APIs)
**Framework**: Jest

```typescript
// tests/unit/modules/order/order.service.test.ts
import { OrderService } from "../../../src/modules/order/order.service";
import { ListingRepository } from "../../../src/modules/listing/listing.repository";
import { OrderRepository } from "../../../src/modules/order/order.repository";

describe("OrderService", () => {
  let service: OrderService;
  let mockListingRepo: jest.Mocked<ListingRepository>;
  let mockOrderRepo: jest.Mocked<OrderRepository>;
  
  beforeEach(() => {
    mockListingRepo = createMockListingRepo();
    mockOrderRepo = createMockOrderRepo();
    service = new OrderService(mockOrderRepo, mockListingRepo, ...);
  });
  
  describe("createOrder", () => {
    it("should reserve listing and create order atomically", async () => {
      // Arrange
      mockListingRepo.findOneAndUpdate.mockResolvedValue(activeListing);
      mockOrderRepo.insertOne.mockResolvedValue({ insertedId: new ObjectId() });
      
      // Act
      const result = await service.createOrder(buyerId, listingId, address);
      
      // Assert
      expect(result.order).toBeDefined();
      expect(mockListingRepo.findOneAndUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ status: "active" }),
        expect.objectContaining({ $set: expect.objectContaining({ status: "reserved" }) })
      );
    });
    
    it("should throw if listing not active", async () => {
      mockListingRepo.findOneAndUpdate.mockResolvedValue(null);
      await expect(service.createOrder(buyerId, listingId, address))
        .rejects.toThrow(ConflictError);
    });
    
    it("should throw if seller tries to buy own listing", async () => {
      mockListingRepo.findOneAndUpdate.mockResolvedValue({ ...activeListing, sellerId: buyerId });
      await expect(service.createOrder(buyerId, listingId, address))
        .rejects.toThrow(ConflictError);
    });
  });
});
```

**Coverage Targets**:
- Services: 90%+
- Utilities: 95%+
- Validation schemas: 100%

### Integration Tests (`tests/integration/`)

**Target**: Full request/response cycles with real database
**Dependencies**: Test MongoDB (separate database)
**Framework**: Jest + Supertest

```typescript
// tests/integration/order-payment-flow.test.ts
import request from "supertest";
import { app } from "../../src/app";
import { db } from "../../src/config/db";
import { auth } from "../../src/lib/auth";

describe("Order & Payment Flow", () => {
  let buyerToken: string;
  let sellerToken: string;
  let adminToken: string;
  let listingId: ObjectId;
  
  beforeAll(async () => {
    // Setup: create users, login, create listing
    await setupTestData();
  });
  
  afterAll(async () => {
    await cleanupTestData();
  });
  
  describe("Complete purchase flow", () => {
    it("should create order, reserve listing, process payment, confirm order", async () => {
      // 1. Create order (reserves listing)
      const orderRes = await request(app)
        .post("/api/orders")
        .set("Authorization", `Bearer ${buyerToken}`)
        .send({ listingId: listingId.toString(), shippingAddress: testAddress })
        .expect(201);
      
      const orderId = orderRes.body.data.orderId;
      expect(orderRes.body.data.order.status).toBe("pending");
      
      // 2. Verify listing reserved
      const listing = await db.collection("listings").findOne({ _id: listingId });
      expect(listing.status).toBe("reserved");
      
      // 3. Initiate payment
      const paymentRes = await request(app)
        .post("/api/payments/init")
        .set("Authorization", `Bearer ${buyerToken}`)
        .send({ orderId })
        .expect(200);
      
      // 4. Simulate SSLCommerz success callback
      const callbackRes = await request(app)
        .post("/api/payments/success")
        .send(mockSSLCommerzSuccessCallback(paymentRes.body.data.transactionId))
        .expect(200);
      
      // 5. Verify order confirmed, listing sold
      const order = await db.collection("orders").findOne({ _id: new ObjectId(orderId) });
      expect(order.status).toBe("confirmed");
      expect(order.paymentStatus).toBe("paid");
      
      const updatedListing = await db.collection("listings").findOne({ _id: listingId });
      expect(updatedListing.status).toBe("sold");
    });
  });
  
  describe("Duplicate payment protection", () => {
    it("should not double-charge for same order", async () => {
      // ... create order, initiate payment
      // First callback
      await request(app).post("/api/payments/success").send(callbackData).expect(200);
      // Second callback (duplicate)
      const res = await request(app).post("/api/payments/success").send(callbackData).expect(200);
      expect(res.body.data.message).toBe("Already processed");
    });
  });
  
  describe("Reservation expiry", () => {
    it("should release listing when payment times out", async () => {
      // Create order with past reservedUntil
      // Run worker
      // Verify listing active, order cancelled
    });
  });
});
```

### Critical Integration Test Scenarios

| Test File | Scenarios |
|-----------|-----------|
| `auth.test.ts` | Register buy/sell, login, logout, Google OAuth, session persistence, JWT verification |
| `listing-moderation.test.ts` | Create pending, admin approve/reject, edit active→pending, seller edit own, admin feature |
| `order-payment-flow.test.ts` | Full flow, duplicate callback, IPN, fail/cancel, reservation expiry, seller buy own listing |
| `seller-approval.test.ts` | Register sell→pending, upgrade flow, admin approve/reject, admin promote, suspend |
| `review-authorization.test.ts` | Create review delivered only, duplicate prevention, buyer only, admin delete |
| `duplicate-payment.test.ts` | Concurrent callbacks, IPN + browser race, validation mismatch |
| `reservation-race-condition.test.ts` | Two buyers same listing, reservation winner, loser gets failure |
| `dashboard-role-access.test.ts` | Admin sees all, seller sees own, user sees buyer, pending seller sees user dashboard |

---

## Client Testing (bechedaw-client)

### Unit Tests (`tests/unit/`)

**Target**: Components, hooks, utilities
**Framework**: Vitest + React Testing Library

```typescript
// tests/unit/components/listing/ListingCard.test.tsx
import { render, screen } from "@testing-library/react";
import { ListingCard } from "@/components/listing/ListingCard";

describe("ListingCard", () => {
  const mockListing = {
    _id: "123",
    title: "iPhone 13",
    price: 5000000, // 50,000 BDT
    condition: "like-new",
    location: "Dhaka",
    images: ["https://imgbb.com/image.jpg"],
    categoryName: "Electronics",
  };
  
  it("renders listing details correctly", () => {
    render(<ListingCard listing={mockListing} />);
    expect(screen.getByText("iPhone 13")).toBeInTheDocument();
    expect(screen.getByText("৳50,000")).toBeInTheDocument();
    expect(screen.getByText("Like New")).toBeInTheDocument();
    expect(screen.getByText("Dhaka")).toBeInTheDocument();
  });
  
  it("shows skeleton when loading", () => {
    render(<ListingCardSkeleton />);
    expect(screen.getByTestId("skeleton-card")).toBeInTheDocument();
  });
});
```

### E2E Tests (`tests/e2e/`)

**Target**: Critical user flows in real browser
**Framework**: Playwright

```typescript
// tests/e2e/auth-flow.spec.ts
import { test, expect } from "@playwright/test";

test.describe("Authentication Flow", () => {
  test("buyer can register and access dashboard", async ({ page }) => {
    await page.goto("/register");
    await page.fill('[name="name"]', "Test Buyer");
    await page.fill('[name="email"]', "buyer@test.com");
    await page.fill('[name="password"]', "Password123");
    await page.selectOption('[name="role"]', "buy");
    await page.click('button[type="submit"]');
    
    // Should redirect to dashboard
    await expect(page).toHaveURL("/dashboard/user");
    await expect(page.locator("text=Total Orders")).toBeVisible();
  });
  
  test("seller registration creates pending application", async ({ page }) => {
    await page.goto("/register");
    await page.fill('[name="name"]', "Test Seller");
    await page.fill('[name="email"]', "seller@test.com");
    await page.fill('[name="password"]', "Password123");
    await page.selectOption('[name="role"]', "sell");
    await page.click('button[type="submit"]');
    
    // Should redirect to user dashboard (pending)
    await expect(page).toHaveURL("/dashboard/user");
    await expect(page.locator("text=Seller Application Pending")).toBeVisible();
  });
  
  test("protected route redirect on refresh", async ({ page }) => {
    // Login first
    await login(page, "buyer@test.com", "Password123");
    await page.goto("/dashboard/user/orders");
    await expect(page.locator("text=My Orders")).toBeVisible();
    
    // Refresh page
    await page.reload();
    // Should NOT redirect to login
    await expect(page).toHaveURL("/dashboard/user/orders");
  });
});

// tests/e2e/checkout-flow.spec.ts
test.describe("Checkout & Payment Flow", () => {
  test("buyer can purchase listing", async ({ page }) => {
    await login(page, "buyer@test.com", "Password123");
    await page.goto("/listings");
    
    // Click first listing
    await page.click('[data-testid="listing-card"]:first-child');
    await expect(page.locator("text=Buy Now")).toBeVisible();
    
    // Click Buy Now → Checkout
    await page.click("text=Buy Now");
    await expect(page).toHaveURL(/\/checkout\//);
    
    // Fill shipping
    await page.fill('[name="name"]', "Test Buyer");
    await page.fill('[name="phone"]', "01700000000");
    await page.fill('[name="address"]', "123 Test Street");
    await page.fill('[name="city"]', "Dhaka");
    await page.click('button:has-text("Continue to Payment")');
    
    // Should redirect to SSLCommerz (sandbox)
    await expect(page).toHaveURL(/sslcommerz/);
  });
});

// tests/e2e/dashboard-access.spec.ts
test.describe("Dashboard Role Access", () => {
  test("pending seller cannot access seller dashboard", async ({ page }) => {
    await login(page, "pending-seller@test.com", "Password123");
    await page.goto("/dashboard/seller");
    // Should show status page, not seller features
    await expect(page.locator("text=Seller Application Pending")).toBeVisible();
    await expect(page.locator("text=My Listings")).not.toBeVisible();
  });
  
  test("approved seller can access seller dashboard", async ({ page }) => {
    await login(page, "approved-seller@test.com", "Password123");
    await page.goto("/dashboard/seller");
    await expect(page.locator("text=My Listings")).toBeVisible();
  });
  
  test("admin can access admin dashboard", async ({ page }) => {
    await login(page, "admin@test.com", "AdminPass123");
    await page.goto("/dashboard/admin");
    await expect(page.locator("text=Total Users")).toBeVisible();
  });
});
```

---

## Acceptance Criteria

### Mandatory Requirements (Grading)

| # | Requirement | Verification Method |
|---|-------------|---------------------|
| 1 | 20 meaningful client commits | `git log --oneline --grep="client" | wc -l` |
| 2 | 12 meaningful server commits | `git log --oneline --grep="server" | wc -l` |
| 3 | README with all required fields | Manual review |
| 4 | Frontend env vars secured | No secrets in client bundle |
| 5 | Backend env vars secured | No secrets in repo |
| 6 | Professional design | Visual review |
| 7 | Unique visual identity | Visual review |
| 8 | No similarity to previous projects | Manual review |
| 9 | Production deployment works | Deploy test |
| 10 | No CORS/404/504 in prod | Integration test |
| 11 | Live link works | Manual test |
| 12 | Route refresh works | E2E test |
| 13 | Auth works for 3 roles | Integration test |
| 14 | Payment works in prod | Integration test |

### Challenge Requirements

| Challenge | Acceptance Criteria |
|-----------|---------------------|
| **1. AI Assistant** | Chat UI works, backend calls Gemini, returns real listings, no hallucination, loading states, error handling |
| **2. Search/Filter/Pagination** | All filters work server-side, pagination ≥2 pages, MongoDB query operators used |
| **3. JWT + RBAC** | BetterAuth JWT, JWKS verification, role middleware, pending seller blocked, ownership checks |
| **4. Analytics** | All 3 dashboards show aggregated data, pipelines use $match/$group/$project/$lookup/$sort |

### Functional Acceptance Criteria

| Feature | Criteria |
|---------|----------|
| **Registration** | Buy→user active, Sell→seller pending, validation works |
| **Login/Logout** | Email/password + Google OAuth, session persists refresh |
| **Seller Upgrade** | User submits app, admin approves→seller, rejects→stays user |
| **Listing CRUD** | Seller creates pending, admin moderates, edit active→pending |
| **Search** | Title/desc search, category, price range, condition, location, sort, pagination |
| **Checkout** | Shipping form, payment init, redirect SSLCommerz |
| **Payment** | Success/fail/cancel/IPN callbacks, validation, idempotent, reservation expiry |
| **Orders** | Buyer: cancel pending, mark delivered; Seller: mark shipped/delivered |
| **Reviews** | Only delivered, once per order, buyer only |
| **Notifications** | Real-time for key events, mark read |
| **Admin** | User ban/promote, seller suspend, listing moderate, category CRUD, refunds |
| **AI Assistant** | Chat widget, product search, category suggest, FAQ answers |
| **Analytics** | User: orders/spending; Seller: listings/sales/revenue; Admin: platform stats |

---

## Test Data Management

### Fixtures

```typescript
// tests/fixtures/users.ts
export const testUsers = {
  admin: { email: "admin@test.com", password: "AdminPass123", role: "admin" },
  buyer: { email: "buyer@test.com", password: "Password123", role: "user" },
  pendingSeller: { email: "pending@test.com", password: "Password123", role: "seller", sellerStatus: "pending" },
  approvedSeller: { email: "seller@test.com", password: "Password123", role: "seller", sellerStatus: "approved" },
  rejectedSeller: { email: "rejected@test.com", password: "Password123", role: "seller", sellerStatus: "rejected" },
};

// tests/fixtures/listings.ts
export const testListings = {
  active: { title: "iPhone 13", price: 5000000, status: "active", ... },
  pending: { title: "MacBook Pro", price: 12000000, status: "pending", ... },
  sold: { title: "iPad Air", price: 3000000, status: "sold", ... },
};
```

### Setup/Teardown

```typescript
// tests/setup.ts
import { MongoClient, Db } from "mongodb";

let testDb: Db;

export async function setupTestDatabase() {
  const client = new MongoClient(process.env.MONGODB_URI_TEST!);
  await client.connect();
  testDb = client.db("bechedaw_test");
  
  // Create indexes
  await createIndexes(testDb);
  
  // Seed test data
  await seedTestData(testDb);
  
  return testDb;
}

export async function teardownTestDatabase() {
  await testDb.dropDatabase();
}

export async function clearTestCollections() {
  const collections = await testDb.listCollections().toArray();
  for (const coll of collections) {
    await testDb.collection(coll.name).deleteMany({});
  }
}
```

---

## CI/CD Integration (Planned)

```yaml
# .github/workflows/test.yml
name: Test

on: [push, pull_request]

jobs:
  server-tests:
    runs-on: ubuntu-latest
    services:
      mongodb:
        image: mongo:7
        ports: ["27017:27017"]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - run: npm run test:unit
      - run: npm run test:integration
  
  client-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20 }
      - run: npm ci
      - run: npm run test:unit
      - run: npm run test:e2e
        env:
          PLAYWRIGHT_BASE_URL: http://localhost:3000
```

---

## Related Documents

- [Implementation Roadmap](11-implementation-roadmap.md)
- [Deployment](10-deployment.md)
- [Domain Workflows](06-domain-workflows.md)