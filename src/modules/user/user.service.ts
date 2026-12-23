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
  name?: string;
  phone?: string;
  address?: string;
  image?: string;
}

// Admin-controlled update inputs — these allow role/sellerStatus/isBanned changes
export interface BanUserInput {
  isBanned: boolean;
}

export interface SuspendSellerInput {
  sellerStatus: "suspended";
}

export interface UnsuspendSellerInput {
  sellerStatus: "approved";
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

  // Only allow name, phone, address, image updates for regular users
  // Admin-controlled updates (ban/suspend/unsuspend) use dedicated functions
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

export async function banUser(adminId: string, userId: string) {
  if (adminId === userId) {
    throw new ServiceError(403, "ADMIN_CANNOT_BAN_SELF", "Admins cannot ban themselves");
  }
  const db = await connectDB();
  const users = db.collection("user");
  const result = await users.updateOne(
    { _id: new ObjectId(userId) },
    { $set: { isBanned: true } },
  );
  if (result.matchedCount === 0) {
    throw new ServiceError(404, "USER_NOT_FOUND", "User not found");
  }
  return getUserProfile(userId);
}

export async function unbanUser(adminId: string, userId: string) {
  if (adminId === userId) {
    throw new ServiceError(403, "ADMIN_CANNOT_UNBAN_SELF", "Admins cannot unban themselves");
  }
  const db = await connectDB();
  const users = db.collection("user");
  const result = await users.updateOne(
    { _id: new ObjectId(userId) },
    { $set: { isBanned: false } },
  );
  if (result.matchedCount === 0) {
    throw new ServiceError(404, "USER_NOT_FOUND", "User not found");
  }
  return getUserProfile(userId);
}

export async function suspendSeller(adminId: string, userId: string) {
  if (adminId === userId) {
    throw new ServiceError(403, "ADMIN_CANNOT_SUSPEND_SELF", "Admins cannot suspend themselves");
  }
  const db = await connectDB();
  const users = db.collection("user");
  const result = await users.updateOne(
    { _id: new ObjectId(userId) },
    { $set: { sellerStatus: "suspended" } },
  );
  if (result.matchedCount === 0) {
    throw new ServiceError(404, "USER_NOT_FOUND", "User not found");
  }
  return getUserProfile(userId);
}

export async function unsuspendSeller(adminId: string, userId: string) {
  if (adminId === userId) {
    throw new ServiceError(403, "ADMIN_CANNOT_UNSUSPEND_SELF", "Admins cannot unsuspend themselves");
  }
  const db = await connectDB();
  const users = db.collection("user");
  // Only restore to approved if the user had an approved seller application;
  // otherwise downgrade to regular user role.
  // First check if they had an approved application.
  const apps = db.collection("sellerApplications");
  const hadApprovedApp = await apps.findOne({ userId, status: "approved" });
  
  if (hadApprovedApp) {
    // Restore to approved seller
    const result = await users.updateOne(
      { _id: new ObjectId(userId) },
      { $set: { sellerStatus: "approved" } },
    );
    if (result.matchedCount === 0) {
      throw new ServiceError(404, "USER_NOT_FOUND", "User not found");
    }
    return getUserProfile(userId);
  } else {
    // Downgrade to regular user role
    const result = await users.updateOne(
      { _id: new ObjectId(userId) },
      { $set: { role: "user", sellerStatus: "rejected" } },
    );
    if (result.matchedCount === 0) {
      throw new ServiceError(404, "USER_NOT_FOUND", "User not found");
    }
    return getUserProfile(userId);
  }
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
