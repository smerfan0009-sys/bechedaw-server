import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config();
import { connectDB, clientPromise } from "../config/db";
async function createIndexes() {
    try {
        const db = await connectDB();
        console.log(`Creating indexes on database: ${db.databaseName}...`);
        // ১. Users & BetterAuth Collections
        await db.collection("user").createIndexes([
            { key: { email: 1 }, unique: true, name: "idx_user_email_unique" },
            { key: { role: 1, sellerStatus: 1 }, name: "idx_user_role_sellerStatus" },
            { key: { isBanned: 1 }, name: "idx_user_isBanned" },
        ]);
        await db.collection("session").createIndexes([
            { key: { token: 1 }, unique: true, name: "idx_session_token_unique" },
            { key: { userId: 1 }, name: "idx_session_userId" },
            { key: { expiresAt: 1 }, expireAfterSeconds: 0, name: "idx_session_ttl" },
        ]);
        await db
            .collection("account")
            .createIndexes([{ key: { userId: 1 }, name: "idx_account_userId" }]);
        // ২. Categories
        await db.collection("categories").createIndexes([
            { key: { slug: 1 }, unique: true, name: "idx_category_slug_unique" },
            { key: { isActive: 1 }, name: "idx_category_active" },
        ]);
        // ৩. Listings (সার্চ, ফিল্টার, সেলার ও স্ট্যাটাস কুয়েরির জন্য)
        await db.collection("listings").createIndexes([
            {
                key: { slug: 1 },
                unique: true,
                sparse: true,
                name: "idx_listing_slug",
            },
            { key: { sellerId: 1, status: 1 }, name: "idx_listing_seller_status" },
            {
                key: { categoryId: 1, status: 1, price: 1 },
                name: "idx_listing_browse",
            },
            { key: { status: 1, createdAt: -1 }, name: "idx_listing_recent" },
            {
                key: { title: "text", description: "text" },
                name: "idx_listing_text_search",
            },
        ]);
        // ৪. Seller Applications
        await db.collection("seller_applications").createIndexes([
            { key: { userId: 1 }, name: "idx_sa_userId" },
            { key: { status: 1, createdAt: -1 }, name: "idx_sa_status_created" },
        ]);
        // ৫. Orders
        await db.collection("orders").createIndexes([
            {
                key: { orderNumber: 1 },
                unique: true,
                sparse: true,
                name: "idx_order_number",
            },
            { key: { buyerId: 1, createdAt: -1 }, name: "idx_order_buyer" },
            {
                key: { sellerId: 1, status: 1, createdAt: -1 },
                name: "idx_order_seller",
            },
            { key: { listingId: 1, status: 1 }, name: "idx_order_listing" },
        ]);
        // ৬. Payments (SSLCommerz tran_id ডুপ্লিকেট পেমেন্ট আটকাতে)
        await db.collection("payments").createIndexes([
            {
                key: { transactionId: 1 },
                unique: true,
                name: "idx_payment_tranId_unique",
            },
            { key: { orderId: 1 }, name: "idx_payment_orderId" },
            { key: { status: 1 }, name: "idx_payment_status" },
        ]);
        // ৭. Reviews
        await db.collection("reviews").createIndexes([
            { key: { listingId: 1, createdAt: -1 }, name: "idx_review_listing" },
            { key: { sellerId: 1 }, name: "idx_review_seller" },
            { key: { orderId: 1 }, unique: true, name: "idx_review_order_unique" },
        ]);
        // ৮. Notifications
        await db
            .collection("notifications")
            .createIndexes([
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
