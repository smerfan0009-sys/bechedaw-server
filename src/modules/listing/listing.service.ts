import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";
import type {
  ListingDoc,
  CreateListingInput,
  UpdateListingInput,
} from "./listing.model.js";

async function getListingFilter(sellerId?: string, status?: string) {
  const filter: any = {};
  if (sellerId) {
    filter.sellerId = new ObjectId(sellerId);
  }
  if (status) {
    filter.status = status;
  }
  return filter;
}

export async function createListing(
  sellerId: string,
  input: CreateListingInput,
  categorySlug: string,
) {
  const db = await connectDB();
  const listings = db.collection<ListingDoc>("listings");

  // Verify category exists
  const category = await db
    .collection<{ slug: string; _id: ObjectId }>("categories")
    .findOne({ slug: categorySlug });

  if (!category) {
    throw new Error(`Category with slug "${categorySlug}" not found`);
  }

  const now = new Date();
  const doc: Omit<ListingDoc, "_id"> = {
    sellerId: new ObjectId(sellerId),
    categoryId: new ObjectId(category._id),
    title: input.title.trim(),
    description: input.description.trim(),
    price: input.price,
    condition: input.condition,
    images: input.images || [],
    location: input.location.trim(),
    status: "pending", // Listings start pending, admin approves
    isFeatured: false,
    createdAt: now,
    updatedAt: now,
  };

  const result = await listings.insertOne(doc as ListingDoc);
  return { _id: result.insertedId, ...doc };
}

export async function getListings(filters: {
  categorySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: "new" | "used" | "refurbished";
  status?: string;
  sortBy?: "price_asc" | "price_desc" | "created_at_desc";
  page?: number;
  limit?: number;
}) {
  const db = await connectDB();
  const listings = db.collection<ListingDoc>("listings");

  const filter: any = { status: "approved" }; // Only show approved listings by default

  if (filters.categorySlug) {
    // Look up category by slug
    const category = await db
      .collection<{ slug: string; _id: ObjectId }>("categories")
      .findOne({ slug: filters.categorySlug });
    if (category) {
      filter.categoryId = new ObjectId(category._id);
    }
  }

  if (filters.minPrice !== undefined) {
    filter.price = { ...filter.price, $gte: filters.minPrice };
  }
  if (filters.maxPrice !== undefined) {
    filter.price = { ...filter.price, $lte: filters.maxPrice };
  }
  if (filters.condition) {
    filter.condition = filters.condition;
  }
  if (filters.status) {
    filter.status = filters.status;
  }

  // Sort
  const sort: any = {};
  if (filters.sortBy === "price_asc") {
    sort.price = 1;
  } else if (filters.sortBy === "price_desc") {
    sort.price = -1;
  } else {
    sort.createdAt = -1; // default newest first
  }

  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(50, filters.limit || 20); // max 50 per page
  const skip = (page - 1) * limit;

  const [items, total] = await Promise.all([
    listings
      .find(filter)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .toArray(),
    listings.countDocuments(filter),
  ]);

  return {
    data: items,
    total,
    page,
    pages: Math.ceil(total / limit),
  };
}

export async function getListingById(listingId: string) {
  const db = await connectDB();
  const listings = db.collection<ListingDoc>("listings");

  const listing = await listings.findOne({
    _id: new ObjectId(listingId),
  });

  if (!listing) {
    throw new Error(`Listing with ID "${listingId}" not found`);
  }
  return listing;
}

export async function updateListing(
  listingId: string,
  input: UpdateListingInput,
  actorId: string,
  actorRole: string,
) {
  const db = await connectDB();
  const listings = db.collection<ListingDoc>("listings");

  // Check ownership
  const existing = await listings.findOne({
    _id: new ObjectId(listingId),
    sellerId: new ObjectId(actorId),
  });

  if (!existing) {
    throw new Error("Not authorized to update this listing");
  }

  const updateData: any = {
    updatedAt: new Date(),
  };

  if (input.title !== undefined) {
    updateData.title = input.title.trim();
  }
  if (input.description !== undefined) {
    updateData.description = input.description.trim();
  }
  if (input.price !== undefined) {
    updateData.price = input.price;
  }
  if (input.condition !== undefined) {
    updateData.condition = input.condition;
  }
  if (input.categoryId !== undefined) {
    // Look up category by slug
    const category = await db
      .collection<{ slug: string; _id: ObjectId }>("categories")
      .findOne({ slug: input.categoryId });
    if (category) {
      updateData.categoryId = new ObjectId(category._id);
    }
  }
  if (input.images !== undefined) {
    updateData.images = input.images;
  }
  if (input.location !== undefined) {
    updateData.location = input.location.trim();
  }
  if (input.status !== undefined) {
    // Only admin can change status
    if (actorRole !== "admin") {
      throw new Error("Only admin can change listing status");
    }
    updateData.status = input.status;
  }
  if (input.isFeatured !== undefined) {
    // Only admin can change featured status
    if (actorRole !== "admin") {
      throw new Error("Only admin can change featured status");
    }
    updateData.isFeatured = input.isFeatured;
  }

  const result = await listings.findOneAndUpdate(
    { _id: new ObjectId(listingId) },
    { $set: updateData },
    { returnDocument: "after" },
  );

  if (!result) {
    throw new Error(`Listing with ID "${listingId}" not found`);
  }
  return result;
}

export async function softDeleteListing(listingId: string, actorId: string, actorRole: string) {
  const db = await connectDB();
  const listings = db.collection<ListingDoc>("listings");

  const result = await listings.findOneAndUpdate(
    {
      _id: new ObjectId(listingId),
      sellerId: new ObjectId(actorId),
    },
    {
      $set: {
        isActive: false,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );

  if (!result) {
    throw new Error(`Listing with ID "${listingId}" not found or not owned`);
  }
  return result;
}
