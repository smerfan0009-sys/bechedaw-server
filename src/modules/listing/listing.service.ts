import { ObjectId } from "mongodb";

import { connectDB } from "../../config/db.js";
import { ServiceError } from "../../lib/http-error.js";
import { notificationService } from "../notification/notification.service.js";

import type {
  ListingDoc,
  CreateListingInput,
  UpdateListingInput,
} from "./listing.model.js";

function parseObjectId(value: string, label: string): ObjectId {
  if (!ObjectId.isValid(value)) {
    throw new ServiceError(400, "INVALID_ID", `Invalid ${label}`);
  }

  return new ObjectId(value);
}

export async function createListing(
  sellerId: string,
  input: CreateListingInput,
  categorySlug: string,
) {
  const db = await connectDB();
  const listings = db.collection<ListingDoc>("listings");

  const sellerObjectId = parseObjectId(sellerId, "seller ID");

  // Verify category exists
  const category = await db
    .collection<{ slug: string; _id: ObjectId }>("categories")
    .findOne({ slug: categorySlug });

  if (!category) {
    throw new ServiceError(
      404,
      "CATEGORY_NOT_FOUND",
      `Category with slug "${categorySlug}" not found`,
    );
  }

  const now = new Date();

  const doc: Omit<ListingDoc, "_id"> = {
    sellerId: sellerObjectId,
    categoryId: new ObjectId(category._id),
    title: input.title.trim(),
    description: input.description.trim(),
    price: input.price,
    condition: input.condition,
    images: input.images || [],
    location: input.location.trim(),
    status: "pending",
    isFeatured: false,
    createdAt: now,
    updatedAt: now,
  };

  const result = await listings.insertOne(doc as ListingDoc);

  return {
    _id: result.insertedId,
    ...doc,
  };
}

export async function getListings(filters: {
  sellerId?: string;
  categoryId?: string;
  minPrice?: number;
  maxPrice?: number;
  condition?: "new" | "used" | "refurbished";
  status?: string;
  adminView?: boolean;
  isFeatured?: boolean;
  sortBy?: "price_asc" | "price_desc" | "created_at_desc";
  title?: string;
  description?: string;
  location?: string;
  page?: number;
  limit?: number;
}) {
  const db = await connectDB();
  const listings = db.collection<ListingDoc>("listings");

  // Base filter
  const filter: Record<string, unknown> = {
    isActive: { $ne: false },
  };

  // Public listings only show approved products
  if (!filters.adminView) {
    filter.status = "approved";
  }

  // Seller's own listings
  if (filters.sellerId) {
    filter.sellerId = parseObjectId(filters.sellerId, "seller ID");

    delete filter.status;
  }

  // Category filter
  if (filters.categoryId) {
    if (ObjectId.isValid(filters.categoryId)) {
      filter.categoryId = new ObjectId(filters.categoryId);
    }
  }

  // Price filters
  if (filters.minPrice !== undefined) {
    filter.price = {
      ...(filter.price as object),
      $gte: filters.minPrice,
    };
  }

  if (filters.maxPrice !== undefined) {
    filter.price = {
      ...(filter.price as object),
      $lte: filters.maxPrice,
    };
  }

  // Condition filter
  if (filters.condition) {
    filter.condition = filters.condition;
  }

  // Status filter
  if (filters.status) {
    filter.status = filters.status;
  }

  // Featured filter
  // This must be applied before skip/limit pagination.
  if (filters.isFeatured !== undefined) {
    filter.isFeatured = filters.isFeatured;
  }

  // Title search
  if (filters.title) {
    filter.title = {
      $regex: new RegExp(filters.title, "i"),
    };
  }

  // Description search
  if (filters.description) {
    filter.description = {
      $regex: new RegExp(filters.description, "i"),
    };
  }

  // Location search
  if (filters.location) {
    filter.location = {
      $regex: new RegExp(filters.location, "i"),
    };
  }

  // Sorting
  const sort: Record<string, 1 | -1> = {};

  if (filters.sortBy === "price_asc") {
    sort.price = 1;
  } else if (filters.sortBy === "price_desc") {
    sort.price = -1;
  } else {
    sort.createdAt = -1;
  }

  // Pagination
  const page = Math.max(1, filters.page || 1);
  const limit = Math.min(50, Math.max(1, filters.limit || 20));
  const skip = (page - 1) * limit;

  // Apply MongoDB filters before pagination
  const [items, total] = await Promise.all([
    listings.find(filter).sort(sort).skip(skip).limit(limit).toArray(),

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

  const objectId = parseObjectId(listingId, "listing ID");

  const listing = await listings.findOne({
    _id: objectId,
  });

  if (!listing) {
    throw new ServiceError(404, "LISTING_NOT_FOUND", "Listing not found");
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

  const listingObjectId = parseObjectId(listingId, "listing ID");

  const actorObjectId = parseObjectId(actorId, "user ID");

  // Find existing listing
  const existing = await listings.findOne({
    _id: listingObjectId,
  });

  if (!existing) {
    throw new ServiceError(404, "LISTING_NOT_FOUND", "Listing not found");
  }

  // Admin can update any listing.
  // Seller can only update their own listing.
  if (
    actorRole !== "admin" &&
    existing.sellerId.toString() !== actorObjectId.toString()
  ) {
    throw new ServiceError(
      403,
      "LISTING_FORBIDDEN",
      "You are not allowed to update this listing",
    );
  }

  const updateData: Record<string, unknown> = {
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
      .findOne({
        slug: input.categoryId,
      });

    if (!category) {
      throw new ServiceError(404, "CATEGORY_NOT_FOUND", "Category not found");
    }

    updateData.categoryId = new ObjectId(category._id);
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
      throw new ServiceError(
        403,
        "FORBIDDEN",
        "Only admin can change listing status",
      );
    }

    updateData.status = input.status;
  }

  if (input.rejectionReason !== undefined) {
    if (actorRole !== "admin") {
      throw new ServiceError(
        403,
        "FORBIDDEN",
        "Only admin can set a rejection reason",
      );
    }

    updateData.rejectionReason = input.rejectionReason
      ? input.rejectionReason.trim()
      : null;
  }

  if (input.isFeatured !== undefined) {
    // Only admin can change featured status
    if (actorRole !== "admin") {
      throw new ServiceError(
        403,
        "FORBIDDEN",
        "Only admin can change featured status",
      );
    }

    updateData.isFeatured = input.isFeatured;
  }

  const result = await listings.findOneAndUpdate(
    { _id: listingObjectId },
    { $set: updateData },
    { returnDocument: "after" },
  );

  if (!result) {
    throw new ServiceError(404, "LISTING_NOT_FOUND", "Listing not found");
  }

  // Notify seller when listing is approved or rejected
  if (
    input.status !== undefined &&
    result.status !== existing.status &&
    (result.status === "approved" || result.status === "rejected")
  ) {
    await notificationService.notifyListingModerated(
      {
        _id: result._id,
        sellerId: result.sellerId,
        title: result.title,
        status: result.status,
      },
      result.status,
      result.rejectionReason,
    );
  }

  return result;
}

export async function softDeleteListing(
  listingId: string,
  actorId: string,
  actorRole: string,
) {
  const db = await connectDB();
  const listings = db.collection<ListingDoc>("listings");

  const listingObjectId = parseObjectId(listingId, "listing ID");

  const existing = await listings.findOne({
    _id: listingObjectId,
  });

  if (!existing) {
    throw new ServiceError(404, "LISTING_NOT_FOUND", "Listing not found");
  }

  if (actorRole !== "admin") {
    const actorObjectId = parseObjectId(actorId, "user ID");

    if (existing.sellerId.toString() !== actorObjectId.toString()) {
      throw new ServiceError(
        403,
        "LISTING_FORBIDDEN",
        "You are not allowed to delete this listing",
      );
    }
  }

  const result = await listings.findOneAndUpdate(
    { _id: listingObjectId },
    {
      $set: {
        isActive: false,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" },
  );

  if (!result) {
    throw new ServiceError(404, "LISTING_NOT_FOUND", "Listing not found");
  }

  return result;
}
