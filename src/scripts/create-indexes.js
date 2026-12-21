import dotenv from "dotenv";
dotenv.config({ path: ".env" });
import { connectDB, clientPromise } from "../config/db";
async function createIndexes() {
    try {
        const db = await connectDB();
        console.log(`Creating indexes on database: ${db.databaseName}...`);
        // 1. Users & BetterAuth Collections
        // BetterAuth-managed indexes are intentionally excluded.
        await db.collection("user").createIndexes([
            {
                key: { role: 1, sellerStatus: 1 },
                name: "idx_user_role_sellerStatus",
            },
            {
                key: { isBanned: 1 },
                name: "idx_user_isBanned",
            },
        ]);
        // Keep only the application-specific session TTL index.
        await db.collection("session").createIndexes([
            {
                key: { expiresAt: 1 },
                expireAfterSeconds: 0,
                name: "idx_session_ttl",
            },
        ]);
        // 2. Categories
        await db.collection("categories").createIndexes([
            {
                key: { slug: 1 },
                unique: true,
                name: "idx_category_slug_unique",
            },
            {
                key: { isActive: 1 },
                name: "idx_category_active",
            },
        ]);
        // 3. Listings
        await db.collection("listings").createIndexes([
            {
                key: { slug: 1 },
                unique: true,
                sparse: true,
                name: "idx_listing_slug",
            },
            {
                key: { sellerId: 1, status: 1 },
                name: "idx_listing_seller_status",
            },
            {
                key: { categoryId: 1, status: 1, price: 1 },
                name: "idx_listing_browse",
            },
            {
                key: { status: 1, createdAt: -1 },
                name: "idx_listing_recent",
            },
            {
                key: { title: "text", description: "text" },
                name: "idx_listing_text_search",
            },
        ]);
        // 4. Seller Applications
        await db.collection("seller_applications").createIndexes([
            {
                key: { userId: 1 },
                name: "idx_sa_userId",
            },
            {
                key: { status: 1, createdAt: -1 },
                name: "idx_sa_status_created",
            },
        ]);
        // 5. Orders
        await db.collection("orders").createIndexes([
            {
                key: { orderNumber: 1 },
                unique: true,
                sparse: true,
                name: "idx_order_number",
            },
            {
                key: { buyerId: 1, createdAt: -1 },
                name: "idx_order_buyer",
            },
            {
                key: { sellerId: 1, status: 1, createdAt: -1 },
                name: "idx_order_seller",
            },
            {
                key: { listingId: 1, status: 1 },
                name: "idx_order_listing",
            },
        ]);
        // 6. Payments
        await db.collection("payments").createIndexes([
            {
                key: { transactionId: 1 },
                unique: true,
                name: "idx_payment_tranId_unique",
            },
            {
                key: { orderId: 1 },
                name: "idx_payment_orderId",
            },
            {
                key: { status: 1 },
                name: "idx_payment_status",
            },
        ]);
        // 7. Reviews
        const reviewsCollection = db.collection("reviews");
        await reviewsCollection.createIndexes([
            {
                key: { listingId: 1, createdAt: -1 },
                name: "idx_review_listing",
            },
            {
                key: { sellerId: 1 },
                name: "idx_review_seller",
            },
            {
                key: { reviewerId: 1, createdAt: -1 },
                name: "idx_review_reviewer",
            },
            {
                key: { orderId: 1, reviewerId: 1 },
                unique: true,
                name: "idx_review_order_reviewer_unique",
            },
        ]);
        console.log("Review indexes created successfully.");
        // 8. Notifications
        await db.collection("notifications").createIndexes([
            {
                key: { userId: 1, isRead: 1, createdAt: -1 },
                name: "idx_notif_user_unread",
            },
        ]);
        console.log("All MongoDB indexes created successfully!");
    }
    catch (error) {
        console.error("Error creating indexes:", error);
        process.exitCode = 1;
    }
    finally {
        const client = await clientPromise;
        await client.close();
    }
}
createIndexes();
