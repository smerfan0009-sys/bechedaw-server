import { MongoClient, Db } from "mongodb";
import dotenv from "dotenv";
dotenv.config({ path: ".env" });

const uri = process.env.MONGODB_URI;

if (!uri) {
  throw new Error("MONGODB_URI is not defined in environment variables");
}

let client: MongoClient;
let db: Db;

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
}

if (!global._mongoClientPromise) {
  client = new MongoClient(uri);
  global._mongoClientPromise = client.connect();
}

export const clientPromise = global._mongoClientPromise;

export async function connectDB(): Promise<Db> {
  if (!db) {
    const connectedClient = await clientPromise;
    db = connectedClient.db("bechedaw");

    await ensurePaymentIndexes(db);

    console.log("Connected to MongoDB Database:", db.databaseName);
  }

  return db;
}

export async function ensurePaymentIndexes(db: Db) {
  const payments = db.collection("payments");

  await payments.createIndexes([
    {
      key: { transactionId: 1 },
      name: "idx_payment_tranId_unique",
      unique: true,
    },
    {
      key: { orderId: 1, status: 1, createdAt: -1 },
      name: "order_status_createdAt",
    },
    {
      key: { buyerId: 1, createdAt: -1 },
      name: "buyer_createdAt",
    },
    {
      key: { sellerId: 1, createdAt: -1 },
      name: "seller_createdAt",
    },
    {
      key: { createdAt: -1 },
      name: "createdAt_desc",
    },
  ]);
}
