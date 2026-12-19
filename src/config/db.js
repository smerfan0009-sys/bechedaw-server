import { MongoClient } from "mongodb";
import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
const uri = process.env.MONGODB_URI;
if (!uri) {
    throw new Error("MONGODB_URI is not defined in environment variables");
}
let client;
let db;
if (!global._mongoClientPromise) {
    client = new MongoClient(uri);
    global._mongoClientPromise = client.connect();
}
export const clientPromise = global._mongoClientPromise;
export async function connectDB() {
    if (!db) {
        const connectedClient = await clientPromise;
        db = connectedClient.db("bechedaw");
        console.log("Connected to MongoDB Database:", db.databaseName);
    }
    return db;
}
