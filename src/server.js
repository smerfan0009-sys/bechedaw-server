import "dotenv/config";
import app from "./app";
import { connectDB } from "./config/db";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
const PORT = process.env.PORT || 4000;
async function startServer() {
    try {
        await connectDB();
        console.log("MongoDB connected successfully");
        app.listen(PORT, () => {
            console.log(`Server running on http://localhost:${PORT}`);
        });
    }
    catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
}
startServer();
