import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";
import { ServiceError } from "../../lib/http-error.js";

interface WishlistUserDocument {
  _id?: ObjectId;
  id?: string;
  wishlist?: ObjectId[];
  updatedAt?: Date;
}
export interface UpdateProfileInput {
  name: string;
  phone: string;
  address: string;
  image: string;
}

function getUserFilter(userId: string) {
  if (!ObjectId.isValid(userId)) {
    return { id: userId };
  }

  return {
    $or: [{ _id: new ObjectId(userId) }, { id: userId }],
  };
}

export async function getUserProfile(userId: string) {
  const db = await connectDB();
  const users = db.collection("user");

  return users.findOne(getUserFilter(userId), {
    projection: {
      email: 1,
      name: 1,
      image: 1,
      phone: 1,
      address: 1,
      role: 1,
      sellerStatus: 1,
      isBanned: 1,
      wishlist: 1,
      createdAt: 1,
      updatedAt: 1,
    },
  });
}

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput,
) {
  const db = await connectDB();
  const users = db.collection("user");

  const result = await users.updateOne(getUserFilter(userId), {
    $set: {
      name: input.name,
      phone: input.phone,
      address: input.address,
      image: input.image,
      updatedAt: new Date(),
    },
  });

  if (result.matchedCount === 0) {
    return null;
  }

  return getUserProfile(userId);
}

export async function getMyWishlist(userId: string) {
  const db = await connectDB();

  const user = await db.collection("user").findOne(getUserFilter(userId), {
    projection: { wishlist: 1 },
  });

  if (!user) {
    throw new ServiceError(404, "USER_NOT_FOUND", "User profile not found.");
  }

  const wishlistIds = Array.isArray(user.wishlist)
    ? user.wishlist
        .map((id: unknown) => {
          if (id instanceof ObjectId) return id;
          if (typeof id === "string" && ObjectId.isValid(id)) {
            return new ObjectId(id);
          }
          return null;
        })
        .filter((id): id is ObjectId => id !== null)
    : [];

  if (wishlistIds.length === 0) {
    return { listings: [], total: 0 };
  }

  const listings = await db
    .collection("listings")
    .find({ _id: { $in: wishlistIds } })
    .sort({ createdAt: -1 })
    .toArray();

  return {
    listings,
    total: listings.length,
  };
}

export async function addToWishlist(userId: string, listingId: string) {
  if (!ObjectId.isValid(listingId)) {
    throw new ServiceError(400, "INVALID_LISTING_ID", "Invalid listing ID.");
  }

  const db = await connectDB();
  const listingObjectId = new ObjectId(listingId);

  const listing = await db.collection("listings").findOne({
    _id: listingObjectId,
  });

  if (!listing) {
    throw new ServiceError(404, "LISTING_NOT_FOUND", "Listing not found.");
  }

  if (!["active", "approved"].includes(listing.status)) {
    throw new ServiceError(
      400,
      "LISTING_UNAVAILABLE",
      "This listing is not available to save.",
    );
  }

  const result = await db.collection("user").updateOne(getUserFilter(userId), {
    $addToSet: { wishlist: listingObjectId },
    $set: { updatedAt: new Date() },
  });

  if (result.matchedCount === 0) {
    throw new ServiceError(404, "USER_NOT_FOUND", "User profile not found.");
  }

  return { listingId, saved: true };
}

export async function removeFromWishlist(userId: string, listingId: string) {
  if (!ObjectId.isValid(listingId)) {
    throw new ServiceError(400, "INVALID_LISTING_ID", "Invalid listing ID.");
  }

  const db = await connectDB();
  const users = db.collection<WishlistUserDocument>("user");

  const result = await users.updateOne(getUserFilter(userId), {
    $pull: {
      wishlist: new ObjectId(listingId),
    },
    $set: {
      updatedAt: new Date(),
    },
  });

  if (result.matchedCount === 0) {
    throw new ServiceError(404, "USER_NOT_FOUND", "User profile not found.");
  }

  return { listingId, saved: false };
}
