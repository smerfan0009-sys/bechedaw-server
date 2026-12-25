import {
  MongoClient,
  Db,
  type CreateIndexesOptions,
  type IndexDescription,
} from "mongodb";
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

function buildIndexOptions(index: IndexDescription): CreateIndexesOptions {
  const options: CreateIndexesOptions = {};

  if (index.name) options.name = index.name;
  if (typeof index.unique === "boolean") options.unique = index.unique;
  if (typeof index.sparse === "boolean") options.sparse = index.sparse;
  if (typeof index.expireAfterSeconds === "number") {
    options.expireAfterSeconds = index.expireAfterSeconds;
  }

  return options;
}

async function syncCollectionIndexes(
  database: Db,
  collectionName: string,
  indexes: IndexDescription[],
) {
  const collection = database.collection(collectionName);

  for (const index of indexes) {
    const options = buildIndexOptions(index);

    try {
      await collection.createIndex(index.key, options);
    } catch (error: unknown) {
      const err = error as { code?: number; codeName?: string };

      if (
        err?.code === 85 ||
        err?.code === 86 ||
        err?.codeName === "IndexOptionsConflict" ||
        err?.codeName === "IndexKeySpecsConflict"
      ) {
        const existingIndexes = await collection.listIndexes().toArray();
        const targetKeyJson = JSON.stringify(index.key);

        for (const existing of existingIndexes) {
          if (
            existing.name &&
            existing.name !== "_id_" &&
            JSON.stringify(existing.key) === targetKeyJson
          ) {
            await collection.dropIndex(existing.name);
          }
        }

        await collection.createIndex(index.key, options);
      } else {
        throw error;
      }
    }
  }
}

export async function connectDB(): Promise<Db> {
  if (!db) {
    const connectedClient = await clientPromise;
    db = connectedClient.db("bechedaw");

    await ensurePaymentIndexes(db);
    await ensureReviewIndexes(db);

    console.log("Connected to MongoDB Database:", db.databaseName);
  }

  return db;
}

export async function ensurePaymentIndexes(database: Db) {
  await syncCollectionIndexes(database, "payments", [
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

export async function ensureReviewIndexes(database: Db) {
  await syncCollectionIndexes(database, "reviews", [
    {
      key: { orderId: 1, reviewerId: 1 },
      name: "idx_review_order_reviewer_unique",
      unique: true,
    },
    {
      key: { reviewerId: 1, createdAt: -1 },
      name: "reviewer_createdAt",
    },
    {
      key: { sellerId: 1, createdAt: -1 },
      name: "seller_createdAt",
    },
  ]);
}
