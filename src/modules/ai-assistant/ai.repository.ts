import type { Filter, Db } from "mongodb";
import { connectDB } from "../../config/db.js";
import type {
  ListingFilter,
} from "../../infrastructure/gemini/types.js";
import type { ListingDoc } from "../../modules/listing/listing.model.js";

let dbClient: Db | null = null;

/** Initialize the MongoDB connection for the repository */
export async function initDb(): Promise<void> {
  dbClient = await connectDB();
}

/** Get the shared Db instance */
export function getDb(): Db | null {
  return dbClient;
}

export class AiRepository {
  private db: Db;

  constructor() {
    this.db = dbClient !;
  }

  private get listings() {
    return this.db.collection<ListingDoc>("listings");
  }

  async findApproved(filter: ListingFilter = {}): Promise<ListingDoc[]> {
    const where: Record<string, unknown> = {
      status: "approved", // Only approved listings
      isActive: { $ne: false }, // Active listings only
    };

    if (filter.categoryId) {
      (where as any).categoryId = filter.categoryId;
    }

    if (filter.minPrice !== undefined) {
      (where.price as any) = { ...(where.price as any), $gte: filter.minPrice };
    }

    if (filter.maxPrice !== undefined) {
      (where.price as any) = { ...(where.price as any), $lte: filter.maxPrice };
    }

    if (filter.condition) {
      (where as any).condition = filter.condition;
    }

    if (filter.keyword) {
      (where as any).title = {
        $regex: filter.keyword,
        $options: "i",
      };
    }

    return this.listings.find(where as Filter<ListingDoc>).sort({ createdAt: -1 }).toArray();
  }
}