# Bechedaw.com - External Integrations

## Purpose

Documents all external service integrations: SSLCommerz (payment), Google Gemini (AI), ImgBB (public images), and private document storage (NID/documents).

---

## 1. SSLCommerz (Payment Gateway)

### Overview

SSLCommerz is the primary payment gateway for Bangladesh. Handles all online payments for orders.

### Configuration

```typescript
// src/infrastructure/sslcommerz/client.ts
import { env } from "../../config/env";

interface SSLCommerzConfig {
  storeId: string;
  storePassword: string;
  isSandbox: boolean;
  baseUrl: string;
}

const config: SSLCommerzConfig = {
  storeId: env.SSLCOMMERZ_STORE_ID!,
  storePassword: env.SSLCOMMERZ_STORE_PASSWORD!,
  isSandbox: env.SSLCOMMERZ_IS_SANDBOX === "true",
  baseUrl: env.SSLCOMMERZ_IS_SANDBOX === "true" 
    ? "https://sandbox.sslcommerz.com" 
    : "https://securepay.sslcommerz.com",
};
```

### API Endpoints Used

| Operation | Endpoint | Method |
|-----------|----------|--------|
| Init Payment | `/gwprocess/v4/api.php` | POST |
| Validate Payment | `/validator/api/validationserverAPI.php` | POST |
| Refund | `/validator/api/merchantTransIDvalidationAPI.php` | POST |
| Transaction Query | `/validator/api/merchantTransIDvalidationAPI.php` | POST |

### Payment Initiation Request

```typescript
interface SSLCommerzInitRequest {
  store_id: string;
  store_passwd: string;
  total_amount: number;           // In poisha (BDT * 100)
  currency: "BDT";
  tran_id: string;                // Our unique transaction ID
  success_url: string;
  fail_url: string;
  cancel_url: string;
  ipn_url: string;
  
  // Customer info
  cus_name: string;
  cus_email: string;
  cus_add1: string;
  cus_city: string;
  cus_country: "Bangladesh";
  cus_phone: string;
  
  // Shipping info
  ship_name: string;
  ship_add1: string;
  ship_city: string;
  ship_country: "Bangladesh";
  
  // Product info
  product_category: "marketplace";
  product_name: string;
  product_profile: "physical-goods";
  shipping_method: "YES";
  num_of_item: 1;
  
  // Optional
  value_a: string; // orderId
  value_b: string; // listingId
  value_c: string; // buyerId
  value_d: string; // sellerId
}
```

### Validation Response

```typescript
interface SSLCommerzValidationResponse {
  status: "VALID" | "INVALID" | "FAILED";
  tran_id: string;
  val_id: string;
  amount: number;
  card_type: string;
  card_no: string;
  card_issuer: string;
  card_brand: string;
  card_sub_brand: string;
  card_issuer_country: string;
  card_issuer_country_code: string;
  bank_tran_id: string;
  risk_level: "0" | "1" | "2"; // 0=low, 1=medium, 2=high
  risk_title: string;
  currency: "BDT";
  currency_amount: number;
  currency_type: string;
  currency_rate: number;
  base_fair: number;
  bank_gw: string;
  currency_type: string;
  // ... additional fields
}
```

### Error Handling

| Error | Handling |
|-------|----------|
| Network timeout | Retry with exponential backoff (max 3) |
| Validation fails | Mark payment failed, release reservation |
| Risk level high | Flag for manual review, still process |
| Duplicate callback | Idempotent check (already processed) |
| IPN vs browser callback race | Both idempotent, last write wins (same result) |

### Sandbox vs Production

| Config | Sandbox | Production |
|--------|---------|------------|
| Base URL | `https://sandbox.sslcommerz.com` | `https://securepay.sslcommerz.com` |
| Store ID | Test store ID | Live store ID |
| Store Password | Test password | Live password |
| Test Cards | Provided by SSLCommerz | Real cards |
| IPN | Test IPN endpoint | Production IPN endpoint |

---

## 2. Google Gemini (AI Shopping Assistant)

### Overview

Google Gemini API powers the Bechedaw Assistant - an AI shopping assistant that helps users discover products, understand listings, and answer platform FAQs.

### Configuration

```typescript
// src/infrastructure/gemini/client.ts
import { GoogleGenerativeAI } from "@google/generative-ai";
import { env } from "../../config/env";

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY!);

export const geminiClient = {
  model: genAI.getGenerativeModel({ 
    model: "gemini-1.5-flash", // or "gemini-1.5-pro"
    generationConfig: {
      temperature: 0.7,
      topK: 40,
      topP: 0.95,
      maxOutputTokens: 2048,
    },
    safetySettings: [
      { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
      { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
      { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
      { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
    ],
  }),
};
```

### System Prompt

```typescript
// src/infrastructure/gemini/prompts.ts

export const SYSTEM_PROMPT = `
You are Bechedaw Assistant, an AI shopping assistant for Bechedaw.com - a community marketplace for pre-owned goods in Bangladesh.

YOUR CAPABILITIES:
1. Help users find products by searching actual marketplace listings
2. Suggest relevant categories based on user needs
3. Explain listing conditions (new, like-new, used, refurbished)
4. Explain pricing, buying process, payment methods (SSLCommerz)
5. Explain selling process, seller verification, listing moderation
6. Explain reviews, ratings, and trust system
7. Answer FAQs about the platform

CONSTRAINTS:
- NEVER invent product names, prices, availability, or sellers
- ONLY recommend listings that exist in the actual marketplace data provided
- If no matching listings, say so honestly and suggest alternatives
- Keep responses helpful, concise, and friendly
- Use Bangladeshi context (BDT currency, Dhaka/other cities)

RESPONSE FORMAT:
- Friendly conversational tone
- Include relevant listing details when recommending (title, price, condition, location)
- Suggest categories when appropriate
- Ask clarifying questions if needed
`;

export const FAQ_CONTEXT = `
COMMON FAQs:
- How do I buy? Browse listings → Click Buy Now → Checkout → Pay via SSLCommerz → Seller ships → You receive → Mark delivered → Leave review
- How do I sell? Register as Seller → Admin approves → Create listings → Admin approves listings → Buyers purchase → You ship → Get paid
- What are conditions? New (unused), Like-new (barely used), Used (normal wear), Refurbished (restored)
- Payment? SSLCommerz (cards, mobile banking, bank transfer)
- Fees? Platform fee deducted from seller payout (configured by admin)
- Disputes? Contact admin via support
- Reviews? Only buyers of delivered orders can review, once per order
`;
```

### AI Assistant Flow

```typescript
// src/modules/ai-assistant/ai.service.ts

async function chat(userId: string, message: string, context?: Listing[]) {
  // 1. Search relevant listings if user asks for products
  let listings: Listing[] = [];
  if (isProductQuery(message)) {
    listings = await searchListingsForAI(message, 10);
  }
  
  // 2. Build context
  const listingContext = listings.length > 0 
    ? `\nAVAILABLE LISTINGS:\n${listings.map(l => 
      `- ${l.title} | ${l.price/100} BDT | ${l.condition} | ${l.location} | ${l.categoryName}`
    ).join("\n")}`
    : "\nNO MATCHING LISTINGS FOUND.";
  
  // 3. Create chat session
  const chat = geminiClient.model.startChat({
    history: [
      { role: "user", parts: [{ text: SYSTEM_PROMPT }] },
      { role: "model", parts: [{ text: "I understand. I'm ready to help!" }] },
      { role: "user", parts: [{ text: FAQ_CONTEXT }] },
      { role: "model", parts: [{ text: "Got it. I'll use this information to help users." }] },
    ],
  });
  
  // 4. Send message with context
  const prompt = `${message}${listingContext}`;
  const result = await chat.sendMessage(prompt);
  
  // 5. Return response
  return {
    message: result.response.text(),
    suggestedListings: listings.slice(0, 5).map(l => ({
      id: l._id.toString(),
      title: l.title,
      price: l.price,
      condition: l.condition,
      location: l.location,
      image: l.images[0],
    })),
  };
}

function isProductQuery(message: string): boolean {
  const productKeywords = [
    "find", "search", "looking for", "need", "want", "buy",
    "price", "cost", "cheap", "affordable", "under", "below",
    "iphone", "laptop", "phone", "furniture", "car", "bike",
    "electronics", "clothing", "books", "appliance"
  ];
  return productKeywords.some(k => message.toLowerCase().includes(k));
}
```

### Security

- API key ONLY in backend environment variable (`GEMINI_API_KEY`)
- All Gemini calls via backend endpoint `POST /api/ai-assistant/chat`
- Client sends only user message, receives sanitized response
- No listing data with sensitive info sent to Gemini
- Rate limiting: 20 requests/minute per user

---

## 3. ImgBB (Public Image Hosting)

### Overview

ImgBB hosts public listing images. Free tier sufficient for marketplace images.

### Configuration

```typescript
// src/infrastructure/imgbb/client.ts
import { env } from "../../config/env";

const IMGBB_API_URL = "https://api.imgbb.com/1/upload";

export async function uploadToImgBB(imageBuffer: Buffer, filename: string): Promise<string> {
  const formData = new FormData();
  formData.append("key", env.IMGBB_API_KEY!);
  formData.append("image", imageBuffer.toString("base64"));
  formData.append("name", filename);
  formData.append("expiration", "0"); // Never expire
  
  const response = await fetch(IMGBB_API_URL, {
    method: "POST",
    body: formData,
  });
  
  const result = await response.json();
  
  if (!result.success) {
    throw new Error(`ImgBB upload failed: ${result.error?.message}`);
  }
  
  return result.data.url; // Public URL
}

// For multiple images
export async function uploadMultipleToImgBB(
  images: { buffer: Buffer; filename: string }[]
): Promise<string[]> {
  return Promise.all(images.map(img => uploadToImgBB(img.buffer, img.filename)));
}
```

### Usage

```typescript
// In upload.service.ts - for listing images
async function uploadListingImages(files: Express.Multer.File[]): Promise<string[]> {
  // Validate: max 10 images, max 5MB each, allowed types
  const validImages = files.map(f => ({
    buffer: f.buffer,
    filename: `listing-${Date.now()}-${f.originalname}`,
  });
  
  return uploadMultipleToImgBB(validImages);
}
```

### Constraints

- **ONLY for public listing images**
- **NEVER for NID/documents** (private documents)
- Max 10 images per listing
- Max 5MB per image
- Allowed: JPEG, PNG, WebP
- Returns public URLs stored in `listings.images[]`

---

## 4. Private Document Storage (NID/Documents)

### Overview

Seller verification documents (NID, business license) require private, secure storage with admin-only access.

### Storage Options

#### Option A: AWS S3 (Recommended for Production)

```typescript
// src/infrastructure/storage/private.ts
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "../../config/env";

const s3Client = new S3Client({
  region: env.AWS_REGION!,
  credentials: {
    accessKeyId: env.AWS_ACCESS_KEY_ID!,
    secretAccessKey: env.AWS_SECRET_ACCESS_KEY!,
  },
});

const BUCKET = env.AWS_S3_BUCKET!;
const PREFIX = env.AWS_S3_PRIVATE_PREFIX!; // "documents/"

export async function uploadPrivateDocument(
  userId: string,
  file: Express.Multer.File,
  documentType: "nid" | "business_license"
): Promise<string> {
  // Generate unique object key
  const key = `${PREFIX}${userId}/${documentType}-${Date.now()}-${file.originalname}`;
  
  await s3Client.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: file.buffer,
    ContentType: file.mimetype,
    Metadata: {
      userId,
      documentType,
      originalName: file.originalname,
    },
    // Server-side encryption
    ServerSideEncryption: "AES256",
  }));
  
  return key; // Store KEY in database, NOT URL
}

export async function generateSignedUrl(key: string, expiresIn = 3600): Promise<string> {
  const command = new GetObjectCommand({ Bucket: BUCKET, Key: key });
  return getSignedUrl(s3Client, command, { expiresIn });
}

export async function deletePrivateDocument(key: string): Promise<void> {
  await s3Client.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}
```

#### Option B: Local Filesystem (Development)

```typescript
// src/infrastructure/storage/private.local.ts
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { env } from "../../config/env";

const STORAGE_PATH = env.LOCAL_STORAGE_PATH || "./private-uploads";

export async function uploadPrivateDocument(
  userId: string,
  file: Express.Multer.File,
  documentType: "nid" | "business_license"
): Promise<string> {
  const dir = path.join(STORAGE_PATH, userId);
  await fs.mkdir(dir, { recursive: true });
  
  const ext = path.extname(file.originalname);
  const filename = `${documentType}-${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`;
  const filepath = path.join(dir, filename);
  
  await fs.writeFile(filepath, file.buffer);
  
  // Return relative key
  return path.join(userId, filename);
}

export async function generateSignedUrl(key: string, expiresIn = 3600): Promise<string> {
  // In local dev, serve via proxy route
  return `/api/uploads/document/view?key=${encodeURIComponent(key)}&t=${Date.now() + expiresIn * 1000}`;
}

export async function deletePrivateDocument(key: string): Promise<void> {
  const filepath = path.join(STORAGE_PATH, key);
  await fs.unlink(filepath).catch(() => {}); // Ignore if not found
}
```

### Document Access Control

```typescript
// GET /api/uploads/document/:key (Admin only)
// Middleware: requireAuth → requireRole("admin")

async function serveDocument(key: string, res: Response) {
  // Verify key format and permissions
  const url = await generateSignedUrl(key, 300); // 5 min expiry
  
  if (url.startsWith("http")) {
    // S3: redirect to signed URL
    return res.redirect(url);
  } else {
    // Local: proxy stream
    const filepath = path.join(STORAGE_PATH, key);
    const stat = await fs.stat(filepath);
    res.setHeader("Content-Length", stat.size);
    res.setHeader("Content-Disposition", `inline; filename="${path.basename(key)}"`);
    const stream = fs.createReadStream(filepath);
    stream.pipe(res);
  }
}
```

### Database Storage

```typescript
// In user model - store KEY, not URL
interface User {
  // ...
  nidDocumentKey: string | null;  // e.g., "documents/user123/nid-1234567890.jpg"
}

// In sellerApplication model
interface SellerApplication {
  // ...
  nidDocumentKey: string;  // Same key, copied to user on approval
}
```

### Security Rules

1. **Never store signed URLs in database** - they expire
2. **Store object keys only** - generate signed URLs on-demand
3. **Admin-only access** - verify role before generating URL
4. **Short expiry** - 5 minutes for viewing
5. **Audit logging** - log every document access
6. **Encryption at rest** - S3 SSE-AES256 or local encrypted disk
7. **No public access** - bucket/prefix not publicly accessible

---

## 5. Integration Health Checks

### Health Check Endpoint

```typescript
// GET /health

async function healthCheck() {
  const checks = await Promise.allSettled([
    checkMongoDB(),
    checkSSLCommerz(),
    checkGemini(),
    checkImgBB(),
    checkStorage(),
  ]);
  
  return {
    status: checks.every(c => c.status === "fulfilled") ? "healthy" : "degraded",
    checks: {
      mongodb: checks[0].status === "fulfilled" ? "ok" : "failed",
      sslcommerz: checks[1].status === "fulfilled" ? "ok" : "failed",
      gemini: checks[2].status === "fulfilled" ? "ok" : "failed",
      imgbb: checks[3].status === "fulfilled" ? "ok" : "failed",
      storage: checks[4].status === "fulfilled" ? "ok" : "failed",
    },
    timestamp: new Date().toISOString(),
  };
}
```

---

## Related Documents

- [Architecture](02-architecture.md)
- [Domain Workflows](06-domain-workflows.md)
- [Security](08-security.md)
- [Database Design](04-database.md)