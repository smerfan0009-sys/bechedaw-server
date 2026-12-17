# Bechedaw Server: Folder Structure

Stack: Express, TypeScript, MongoDB native driver, Zod, BetterAuth (MongoDB adapter + JWT plugin), SSLCommerz, Gemini.
Read `docs/requirements.md` first. Where it is unclear, follow the "Business rules" below.

```
bechedaw-server/
├── .agents/skills/
├── docs/
│   ├── requirements.md
│   ├── FOLDER_STRUCTURE.md
│   ├── API.md
│   └── DATABASE.md
├── src/
│   ├── config/
│   │   ├── env.ts                  # validate env variables with Zod
│   │   └── db.ts                   # one reusable MongoDB connection
│   ├── lib/
│   │   ├── auth.ts                 # BetterAuth setup
│   │   ├── roles.ts
│   │   ├── http-error.ts
│   │   ├── api-response.ts
│   │   └── pagination.ts
│   ├── middleware/
│   │   ├── require-auth.ts         # verify JWT, load user, block banned
│   │   ├── require-role.ts
│   │   ├── require-approved-seller.ts
│   │   ├── validate.ts
│   │   ├── rate-limit.ts
│   │   └── error-handler.ts
│   ├── infrastructure/
│   │   ├── sslcommerz/client.ts
│   │   ├── gemini/client.ts
│   │   └── imgbb/client.ts
│   ├── modules/
│   │   ├── user/                   # profile, wishlist, ban, promote, suspend
│   │   ├── seller-application/
│   │   ├── category/
│   │   ├── listing/                # CRUD, search, moderation, feature
│   │   ├── order/
│   │   ├── payment/
│   │   ├── review/
│   │   ├── notification/
│   │   ├── analytics/              # aggregation pipelines, 3 dashboards
│   │   ├── upload/
│   │   └── chat/                   # also: intent.ts, faq.ts
│   ├── routes/index.ts
│   ├── scripts/
│   │   ├── seed-admin.ts
│   │   ├── seed-categories.ts
│   │   ├── seed-demo.ts            # test accounts and listings
│   │   └── create-indexes.ts
│   ├── types/
│   │   ├── express.d.ts
│   │   └── sslcommerz-lts.d.ts
│   ├── app.ts
│   └── server.ts
├── .env.example
├── .gitignore
├── AGENTS.md
├── README.md
├── package.json
└── tsconfig.json
```

## Module pattern

Each module has `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts`, `*.model.ts`, `*.validation.ts`.
Flow: routes → controller → service → repository. Only repositories touch the database. Skip a file a module does not need.
Admin actions live inside their own module, guarded by `requireRole("admin")`.

## API map (prefix `/api`)

| Module | Public | Logged in / owner | Admin |
|---|---|---|---|
| auth | `/auth/*` (BetterAuth) | | |
| user | | `GET, PATCH /users/me`; `GET /users/me/wishlist`; `POST, DELETE /users/me/wishlist/:listingId` | `GET /users`, `GET /users/:id`, `PATCH /users/:id/{ban,promote,suspend}` |
| seller-application | | `POST /seller-applications`, `GET /seller-applications/me` | `GET /seller-applications`, `PATCH /:id/{approve,reject}` |
| category | `GET /categories` | | `POST, PATCH, DELETE` |
| listing | `GET /listings`, `/listings/featured`, `/listings/:id` | Seller: `POST /listings`, `GET /listings/mine`, `PATCH, DELETE /listings/:id` | `GET /listings/admin`, `PATCH /:id/{approve,reject,feature}`, `DELETE` |
| order | | `POST /orders`, `GET /orders/{mine,sales,:id}`, `PATCH /:id/{ship,deliver,cancel}` | `GET /orders`, `PATCH /:id/refund` |
| payment | Gateway: `POST /payments/{success,fail,cancel,ipn}` | `POST /payments/init`, `GET /payments/{mine,sales}` | `GET /payments` |
| review | `GET /reviews/seller/:id`, `/reviews/testimonials` | `POST /reviews`, `GET /reviews/mine` | `GET, DELETE` |
| notification | | `GET /notifications`, `PATCH /:id/read`, `/read-all` | |
| analytics | | `GET /stats/{user,seller}` | `GET /stats/admin` |
| upload | | `POST /uploads` | |
| chat | `POST /chat` (rate limited) | | |

Declare fixed paths (`/featured`, `/mine`, `/admin`) before `/:id`.

## Business rules

**Auth**
- Collections: `users`, `categories`, `listings`, `orders`, `payments`, `reviews`, `sellerApplications`, `notifications` (the 8th). BetterAuth also creates `session`, `account`, `verification`, `jwks`.
- Set BetterAuth's user model to `users` and map `image` to `profileImage`.
- BetterAuth keeps the password hash in `account`. Never add a password field to `users`.
- Registration accepts only "buy" or "sell". The server decides `role`. Admin is created only by the seed script.
- The JWT identifies the user. Read `role`, `sellerStatus`, `isBanned` from the database on every protected request, so bans and approvals apply immediately.

**Seller**
- Registering as seller creates a `pending` application. The seller can add business details and document later.
- Rejected at registration: stays `seller` with `sellerStatus: rejected`. Rejected upgrade request: stays `user`.
- Suspend sets `sellerStatus: rejected`. Ban sets `isBanned`. Both take the seller's active listings off the public site.
- Only admins can see the NID/document URL.

**Listing**
- `pending` → approve → `active` (public) or `rejected` → paid → `sold`.
- Editing an active listing sends it back to `pending`. Sold listings cannot be edited.
- Delete is soft (`deletedAt`). A category with any listing cannot be deleted.
- Extra fields: `reservedUntil`, `reservedBy`, `deletedAt`, `rejectionReason`.
- Search uses escaped `$regex` on title and description.

**Order and payment**
- Create the order as `pending` / `unpaid`, then start payment. Store a `listingSnapshot` (title, price, image) on the order.
- Amount always comes from the database. Sellers cannot buy their own listing.
- Starting payment reserves the listing for a limited time. Fail or cancel releases it.
- After server-side validation, switch the listing `active` → `sold` atomically. If it is already sold, flag the payment for refund.
- Status: `pending` → `confirmed` → `shipped` (seller) → `delivered` (buyer or seller). `refunded` is admin only. Buyers may cancel only while `pending`.
- A repeated gateway callback must change nothing.

**Review**
- Only the buyer, only for a `delivered` order, once per order.

## Indexes
- Unique: `users.email`, `payments.transactionId`, `reviews.orderId`
- Partial unique: `payments.orderId` where `status = "paid"`; `sellerApplications.userId` where `status = "pending"`
- Query: `listings {status, categoryId, price}`, `orders {buyerId}`, `orders {sellerId}`
