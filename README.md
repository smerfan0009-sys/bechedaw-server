<div align="center">

# ⚙️ Bechedaw.com — Server

### REST API for a Community Buy & Sell Marketplace for Pre-Owned Goods

_The engine behind giving good things a second life._

[![Live API](https://img.shields.io/badge/🚀_Live_API-Online-10b981?style=for-the-badge)](https://bechedaw-server-eosin-tau.vercel.app/)
[![Live Website](https://img.shields.io/badge/🌐_Live_Website-Visit-0ea5e9?style=for-the-badge)](https://bechedaw-client-phi.vercel.app/)

![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB_Driver-7-47A248?logo=mongodb&logoColor=white)
![Better Auth](https://img.shields.io/badge/Better_Auth-1.7-111111)
![Stripe](https://img.shields.io/badge/Stripe-Checkout-635BFF?logo=stripe&logoColor=white)
![Gemini](https://img.shields.io/badge/Google-Gemini-8E75B2?logo=googlegemini&logoColor=white)

[Purpose](#-purpose) •
[Features](#-key-features) •
[Test Accounts](#-test-credentials) •
[Packages](#-npm-packages-used) •
[API](#-api-reference) •
[Setup](#-getting-started)

</div>

---

## 🎯 Purpose

Bechedaw replaces scattered social media buy-and-sell posts with one trusted marketplace. This server holds its business logic: authentication, seller approval, listing moderation, orders, payments, reviews and the AI shopping assistant.

## 🔗 Links

|                          | URL                                                |
| ------------------------ | -------------------------------------------------- |
| ⚙️ **Live API**          | https://bechedaw-server-eosin-tau.vercel.app/      |
| 🌐 **Live website**      | https://bechedaw-client-phi.vercel.app/            |
| 🗄️ **Server repository** | https://github.com/smerfan0009-sys/bechedaw-server |
| 💻 **Client repository** | https://github.com/smerfan0009-sys/bechedaw-client |

## 🔐 Test Credentials

Log in on the [website](https://bechedaw-client-phi.vercel.app/login).

| Role                     | Email                 | Password    | What it can do                                                  |
| ------------------------ | --------------------- | ----------- | --------------------------------------------------------------- |
| 👑 **Admin**             | `admin0009@gmail.com` | `Admin@123` | Manage users, sellers, listings, categories, orders and reviews |
| 🏪 **Seller** (approved) | `seller123@gmail.com` | `Sller123`  | Manage listings and sales, and also buy                         |
| 🛒 **Buyer**             | `buyer123@gmail.com`  | `Buyer123`  | Browse, save, purchase and review                               |

> These are shared demo accounts. Please do not change their passwords or delete data.

## ✨ Key Features

| Area                  | What the API does                                                              |
| --------------------- | ------------------------------------------------------------------------------ |
| 🔑 **Identity**       | Email and password login, Google OAuth, sessions and JWT verification          |
| 🛡️ **Access control** | Role checks, banned-user checks, seller approval and ownership validation      |
| 🏷️ **Listings**       | CRUD, moderation, featured items, search, filters, sorting and pagination      |
| 📦 **Orders**         | Buyer and seller views, cancel, confirm, ship and delivery                     |
| 💳 **Payments**       | Stripe Checkout, session verification and signed webhooks                      |
| ⭐ **Reviews**        | Order-linked reviews with admin moderation                                     |
| 🔔 **Engagement**     | Notifications, wishlist and profiles                                           |
| 📊 **Analytics**      | Separate metrics for admin, seller and buyer                                   |
| 🤖 **Assistant**      | Gemini-powered shopping chat using marketplace listings                        |
| 🚦 **Rate limiting**  | 120/min general, 60/min listing search, 20/min AI chat, 10 per 15 min payments |

### 🔄 Order lifecycle

```mermaid
flowchart LR
  A([Order placed<br/>pending]) -- "payment verified,<br/>seller confirms" --> B([confirmed])
  B -- seller ships --> C([shipped])
  C -- buyer receives --> D([delivered])
  A -- buyer cancels --> X([cancelled])
  D --> R([⭐ Review])
```

## 📦 npm Packages Used

| Package                      | Used for                           |
| ---------------------------- | ---------------------------------- |
| `express`                    | REST API framework                 |
| `mongodb`                    | Native database driver             |
| `better-auth`                | Authentication and sessions        |
| `@better-auth/mongo-adapter` | MongoDB storage for Better Auth    |
| `jose`                       | JWT verification                   |
| `zod`                        | Environment and request validation |
| `stripe`                     | Payments and webhooks              |
| `multer`                     | File upload handling               |
| `cors`                       | Cross-origin requests              |
| `dotenv`                     | Environment variables              |

<details>
<summary><b>Dev dependencies and others</b></summary>

<br>

**Dev:** `typescript`, `tsx`, `nodemon`, `@types/cors`, `@types/express`, `@types/multer`, `@types/node`

**Declared but not currently imported:** `sslcommerz-lts`

</details>

## 🏗️ Architecture

```mermaid
flowchart LR
  C[Next.js Client] --> E[Express API]
  E --> BA[Better Auth]
  E --> MW[Auth and validation<br/>middleware]
  MW --> S[Controllers and services]
  S --> DB[(MongoDB)]
  BA --> DB
  S --> ST[Stripe]
  S --> G[Google Gemini]
  S --> I[ImgBB]
```

## 🗃️ Database

| Collection           | Stores                            |
| -------------------- | --------------------------------- |
| `user`               | Accounts, roles and profiles      |
| `categories`         | Listing categories                |
| `listings`           | Seller items and moderation state |
| `orders`             | Order records                     |
| `payments`           | Payments linked to orders         |
| `reviews`            | Order reviews                     |
| `sellerApplications` | Seller requests                   |
| `notifications`      | User notifications                |

```mermaid
erDiagram
  USER ||--o{ LISTING : owns
  CATEGORY ||--o{ LISTING : classifies
  USER ||--o{ ORDER : "buys or sells"
  ORDER ||--o{ PAYMENT : has
  ORDER ||--o| REVIEW : receives
  USER ||--o{ SELLER_APPLICATION : submits
  USER ||--o{ NOTIFICATION : receives
```

## 📡 API Reference

All paths start with `/api`. 🌍 Public · 👤 Logged in · 🏪 Approved seller · 👑 Admin

<details>
<summary><b>🔑 Auth and profile</b></summary>

| Method       | Endpoint                  | Access |
| ------------ | ------------------------- | ------ |
| GET, POST    | `/auth/*`                 | Varies |
| GET, PATCH   | `/me`                     | 👤     |
| GET          | `/me/wishlist`            | 👤     |
| POST, DELETE | `/me/wishlist/:listingId` | 👤     |
| GET, PATCH   | `/me/seller-profile`      | 🏪     |

</details>

<details>
<summary><b>🏷️ Categories and listings</b></summary>

| Method      | Endpoint                               | Access              |
| ----------- | -------------------------------------- | ------------------- |
| GET         | `/categories`, `/categories/:slug`     | 🌍                  |
| POST        | `/categories`                          | 👑                  |
| PUT, DELETE | `/categories/:slug`                    | 👑                  |
| GET         | `/listings`                            | 🌍                  |
| GET         | `/listings/:listingId`                 | 👤                  |
| GET         | `/listings/me`                         | 🏪                  |
| POST        | `/listings`                            | 🏪                  |
| PUT, DELETE | `/listings/:listingId`                 | 👤 (access checked) |
| GET         | `/listings/admin/all`                  | 👑                  |
| PATCH       | `/listings/:listingId/moderation`      | 👑                  |
| PATCH       | `/listings/:listingId/toggle-featured` | 👑                  |

</details>

<details>
<summary><b>📦 Orders and payments</b></summary>

| Method | Endpoint                                         | Access           |
| ------ | ------------------------------------------------ | ---------------- |
| POST   | `/orders`                                        | 👤               |
| GET    | `/orders/me`, `/orders/:id`                      | 👤               |
| PATCH  | `/orders/:id/cancel`, `/orders/:id/deliver`      | 👤 (buyer)       |
| GET    | `/orders/seller`                                 | 🏪               |
| PATCH  | `/orders/:id/confirm`, `/orders/:id/ship`        | 🏪               |
| POST   | `/payments/initiate`, `/payments/verify-session` | 👤               |
| POST   | `/payments/stripe/webhook`                       | Stripe signature |
| GET    | `/payments/me`, `/payments/:id`                  | 👤               |
| GET    | `/payments/seller`                               | 🏪               |
| GET    | `/payments/admin/all`                            | 👑               |

</details>

<details>
<summary><b>⭐ Reviews, sellers and notifications</b></summary>

| Method | Endpoint                                                              | Access |
| ------ | --------------------------------------------------------------------- | ------ |
| GET    | `/reviews`                                                            | 🌍     |
| GET    | `/reviews/me`, `/reviews/:id`, `/reviews/order/:orderId`              | 👤     |
| POST   | `/reviews`                                                            | 👤     |
| POST   | `/seller-applications`                                                | 👤     |
| GET    | `/seller-applications/me`                                             | 👤     |
| GET    | `/seller-applications`                                                | 👑     |
| PATCH  | `/seller-applications/:id/approve`, `/seller-applications/:id/reject` | 👑     |
| GET    | `/notifications`, `/notifications/unread-count`                       | 👤     |
| PATCH  | `/notifications/read-all`, `/notifications/:id/read`                  | 👤     |
| DELETE | `/notifications/:id`                                                  | 👤     |

</details>

<details>
<summary><b>👑 Admin, analytics, AI and uploads</b></summary>

| Method | Endpoint                                                     | Access |
| ------ | ------------------------------------------------------------ | ------ |
| GET    | `/admin/users`, `/admin/orders`, `/admin/reviews`            | 👑     |
| PATCH  | `/admin/users/:id/ban`, `/admin/users/:id/unban`             | 👑     |
| POST   | `/admin/sellers/:id/suspend`, `/admin/sellers/:id/unsuspend` | 👑     |
| POST   | `/admin/orders/:id/refund` (records a refund request)        | 👑     |
| DELETE | `/admin/reviews/:id`                                         | 👑     |
| GET    | `/analytics/admin/metrics`                                   | 👑     |
| GET    | `/analytics/seller/metrics`                                  | Seller |
| GET    | `/analytics/user/metrics`                                    | 👤     |
| POST   | `/ai/chat`                                                   | 👤     |
| POST   | `/upload/avatar`                                             | 🌍     |
| POST   | `/upload/profile-avatar`, `/upload/listings`                 | 👤     |

</details>

## 📁 Project Structure

```text
src/
├── config/          # Environment, database, CORS
├── infrastructure/  # External integrations
├── lib/             # Auth and shared helpers
├── middleware/      # Auth, roles, validation, rate limits
├── modules/         # Feature routes, controllers, services
├── routes/          # API route composition
├── scripts/         # Admin seed and index creation
├── types/           # Type declarations
├── app.ts           # Express app
└── server.ts        # Local entry point
```

## 🛠️ Getting Started

**Requirements:** Node.js 20.19 or newer, npm and a MongoDB instance.

```bash
git clone https://github.com/smerfan0009-sys/bechedaw-server.git
cd bechedaw-server
npm install
```

Create a `.env` file:

```dotenv
NODE_ENV=development
PORT=4000
MONGODB_URI=mongodb://localhost:27017
BETTER_AUTH_SECRET=replace-with-a-random-secret-of-32-chars-or-more
BETTER_AUTH_URL=http://localhost:4000
SERVER_URL=http://localhost:4000
CLIENT_URL=http://localhost:3000
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
IMGBB_API_KEY=your-imgbb-key
STRIPE_SECRET_KEY=your-stripe-test-key
STRIPE_WEBHOOK_SECRET=your-webhook-secret
STRIPE_CURRENCY=usd

# Needed for the AI assistant
GEMINI_API_KEY=your-gemini-key
GEMINI_MODEL=your-model
GEMINI_TIMEOUT_MS=30000

# Optional: used by the admin seed
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=choose-a-strong-password
ADMIN_NAME=Development Admin
```

```bash
npm run db:indexes   # create database indexes
npm run seed:admin   # create or promote the admin (writes to the database)
npm run dev          # http://localhost:4000
```

| Script               | Action                              |
| -------------------- | ----------------------------------- |
| `npm run dev`        | Development server with auto reload |
| `npm run build`      | Compile TypeScript to `dist/`       |
| `npm run start`      | Run the compiled server             |
| `npm run seed:admin` | Seed the admin account              |
| `npm run db:indexes` | Create indexes                      |

> The database name is currently fixed to `bechedaw`.

## 🔒 Security

- Protected routes reload the user from the database, so bans and role changes apply immediately
- Stripe webhooks are signature-verified
- CORS allows the configured client origin with credentials
- Keep all secrets in environment variables and never commit them

## 🚀 Deployment

Deployed on **Vercel**. Add the environment variables in the project settings and set:

- `CLIENT_URL` to the frontend URL
- `BETTER_AUTH_URL` and `SERVER_URL` to the public API URL
- Google OAuth callback URLs for the deployed domain
- A Stripe webhook pointing to `/api/payments/stripe/webhook`

---

<div align="center">

**Made with 💚 for a more sustainable community marketplace**

⭐ If you like this project, give it a star!

</div>
