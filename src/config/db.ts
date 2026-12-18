import { MongoClient, type Db } from "mongodb";
import { env } from "./env";

const globalForMongo = globalThis as unknown as {
  mongoClient?: MongoClient;
  mongoPromise?: Promise<MongoClient>;
};

export const client =
  globalForMongo.mongoClient ?? new MongoClient(env.MONGODB_URI);

if (env.NODE_ENV !== "production") {
  globalForMongo.mongoClient = client;
}

let dbInstance: Db | null = null;

export async function connectDB(): Promise<Db> {
  if (dbInstance) return dbInstance;

  if (!globalForMongo.mongoPromise) {
    globalForMongo.mongoPromise = client.connect();
  }

  await globalForMongo.mongoPromise;
  dbInstance = client.db(env.MONGODB_DB_NAME);
  return dbInstance;
}

export const db = client.db(env.MONGODB_DB_NAME);
