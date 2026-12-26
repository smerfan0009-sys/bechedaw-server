import {
  MongoClient,
  type Db,
  type CreateIndexesOptions,
  type IndexDescription,
} from "mongodb";

import dotenv from "dotenv";

dotenv.config({ path: ".env" });

const databaseName = process.env.MONGODB_DB_NAME?.trim() || "bechedaw";

const uri: string = process.env.MONGODB_URI?.trim() ?? "";

if (!uri) {
  throw new Error("MONGODB_URI is not defined in environment variables");
}

// ============================================
// GLOBAL CONNECTION CACHE
// ============================================

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
  var _mongoDbPromise: Promise<Db> | undefined;
  var _mongoIndexPromise: Promise<void> | undefined;
}

// ============================================
// MONGODB CLIENT
// ============================================

function getMongoClientPromise(): Promise<MongoClient> {
  if (global._mongoClientPromise) {
    return global._mongoClientPromise;
  }

  const mongoClient = new MongoClient(uri, {
    maxPoolSize: 10,
    minPoolSize: 0,
    serverSelectionTimeoutMS: 10000,
    connectTimeoutMS: 10000,
  });

  const connectionPromise = mongoClient.connect().catch((error: unknown) => {
    global._mongoClientPromise = undefined;

    console.error("[MongoDB] Connection failed:", error);

    throw error;
  });

  global._mongoClientPromise = connectionPromise;

  return connectionPromise;
}

export const clientPromise = getMongoClientPromise();

// ============================================
// INDEX OPTIONS
// ============================================

function buildIndexOptions(index: IndexDescription): CreateIndexesOptions {
  const options: CreateIndexesOptions = {};

  if (index.name) {
    options.name = index.name;
  }

  if (typeof index.unique === "boolean") {
    options.unique = index.unique;
  }

  if (typeof index.sparse === "boolean") {
    options.sparse = index.sparse;
  }

  if (typeof index.expireAfterSeconds === "number") {
    options.expireAfterSeconds = index.expireAfterSeconds;
  }

  return options;
}

// ============================================
// INDEX SYNCHRONIZATION
// ============================================

async function syncCollectionIndexes(
  database: Db,
  collectionName: string,
  indexes: IndexDescription[],
): Promise<void> {
  const collection = database.collection(collectionName);

  for (const index of indexes) {
    try {
      await collection.createIndex(index.key, buildIndexOptions(index));
    } catch (error: unknown) {
      const mongoError = error as {
        code?: number;
        codeName?: string;
      };

      // Never automatically drop production indexes.
      if (
        mongoError.code === 85 ||
        mongoError.code === 86 ||
        mongoError.codeName === "IndexOptionsConflict" ||
        mongoError.codeName === "IndexKeySpecsConflict"
      ) {
        console.warn(
          `[MongoDB] Skipping conflicting index "${index.name}" on "${collectionName}".`,
          error,
        );

        continue;
      }

      throw error;
    }
  }
}

// ============================================
// PAYMENT INDEXES
// ============================================

export async function ensurePaymentIndexes(database: Db): Promise<void> {
  await syncCollectionIndexes(database, "payments", [
    {
      key: { transactionId: 1 },
      name: "idx_payment_tranId_unique",
      unique: true,
    },
    {
      key: {
        orderId: 1,
        status: 1,
        createdAt: -1,
      },
      name: "order_status_createdAt",
    },
    {
      key: {
        buyerId: 1,
        createdAt: -1,
      },
      name: "buyer_createdAt",
    },
    {
      key: {
        sellerId: 1,
        createdAt: -1,
      },
      name: "seller_createdAt",
    },
    {
      key: {
        createdAt: -1,
      },
      name: "createdAt_desc",
    },
  ]);
}

// ============================================
// REVIEW INDEXES
// ============================================

export async function ensureReviewIndexes(database: Db): Promise<void> {
  await syncCollectionIndexes(database, "reviews", [
    {
      key: {
        orderId: 1,
        reviewerId: 1,
      },
      name: "idx_review_order_reviewer_unique",
      unique: true,
    },
    {
      key: {
        reviewerId: 1,
        createdAt: -1,
      },
      name: "reviewer_createdAt",
    },
    {
      key: {
        sellerId: 1,
        createdAt: -1,
      },
      name: "seller_createdAt",
    },
  ]);
}

// ============================================
// BACKGROUND INDEX INITIALIZATION
// ============================================

function initializeIndexesInBackground(database: Db): void {
  if (global._mongoIndexPromise) {
    return;
  }

  global._mongoIndexPromise = (async () => {
    try {
      await ensurePaymentIndexes(database);
      await ensureReviewIndexes(database);

      console.log("[MongoDB] Database indexes initialized.");
    } catch (error) {
      // Index errors must not break normal API requests.
      console.error(
        "[MongoDB] Index initialization failed. Database operations will continue.",
        error,
      );
    }
  })();
}

// ============================================
// DATABASE CONNECTION
// ============================================

export function connectDB(): Promise<Db> {
  const existingPromise = global._mongoDbPromise;

  if (existingPromise) {
    return existingPromise;
  }

  let databasePromise: Promise<Db>;

  databasePromise = getMongoClientPromise()
    .then((connectedClient) => {
      const database = connectedClient.db(databaseName);

      console.log("[MongoDB] Connected to database:", database.databaseName);

      // Run index setup separately so it cannot block API requests.
      initializeIndexesInBackground(database);

      return database;
    })
    .catch((error: unknown) => {
      if (global._mongoDbPromise === databasePromise) {
        global._mongoDbPromise = undefined;
      }

      console.error("[MongoDB] Database initialization failed:", error);

      throw error;
    });

  global._mongoDbPromise = databasePromise;

  return databasePromise;
}
