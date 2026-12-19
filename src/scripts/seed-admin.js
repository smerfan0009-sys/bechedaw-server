import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
dotenv.config(); // fallback to .env
import { connectDB, clientPromise } from "../config/db";
import { auth } from "../lib/auth";
async function seedAdmin() {
    const adminEmail = process.env.ADMIN_EMAIL || "admin@bechedaw.com";
    const adminPassword = process.env.ADMIN_PASSWORD || "Admin@123456";
    const adminName = process.env.ADMIN_NAME || "Bechedaw Admin";
    try {
        const db = await connectDB();
        const usersCollection = db.collection("user");
        // ১. চেক করুন অ্যাডমিন আগে থেকেই আছে কি না (Idempotent)
        const existingAdmin = await usersCollection.findOne({ email: adminEmail });
        if (existingAdmin) {
            if (existingAdmin.role !== "admin") {
                await usersCollection.updateOne({ _id: existingAdmin._id }, {
                    $set: {
                        role: "admin",
                        emailVerified: true,
                        isBanned: false,
                        updatedAt: new Date(),
                    },
                });
                console.log(`Updated existing user (${adminEmail}) to admin role.`);
            }
            else {
                console.log(`Admin user (${adminEmail}) already exists. Skipping.`);
            }
            return;
        }
        // ২. BetterAuth API দিয়ে ইউজার তৈরি করুন (যাতে password hash ও account রেকর্ড ঠিক থাকে)
        const res = await auth.api.signUpEmail({
            body: {
                email: adminEmail,
                password: adminPassword,
                name: adminName,
            },
        });
        if (!res?.user) {
            throw new Error("Failed to create admin user via BetterAuth");
        }
        // ৩. ইউজারের role আপডেট করে 'admin' ও emailVerified: true সেট করুন
        await usersCollection.updateOne({ email: adminEmail }, {
            $set: {
                role: "admin",
                emailVerified: true,
                isBanned: false,
                updatedAt: new Date(),
            },
        });
        console.log("Admin user seeded successfully!");
        console.log(`Email: ${adminEmail}`);
        console.log(`Password: ${adminPassword}`);
    }
    catch (error) {
        console.error("Error seeding admin:", error);
        process.exitCode = 1;
    }
    finally {
        const client = await clientPromise;
        await client.close();
    }
}
seedAdmin();
