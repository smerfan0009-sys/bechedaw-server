import { ObjectId } from "mongodb";
import { connectDB } from "../../../config/db.js";

export async function userPipeline(userId: string) {
  const db = await connectDB();
  const users = db.collection("user");
  const listings = db.collection("listings");
  const orders = db.collection("orders");

  const userObjectId = ObjectId.isValid(userId) ? new ObjectId(userId) : null;
  const ownerFilter = userObjectId ?? userId;

  // Get user info
  const user = await users.findOne(
    userObjectId ? { _id: userObjectId } : { id: userId },
  );
  if (!user) {
    throw new Error(`User not found: ${userId}`);
  }

  // User's listings (saved/wishlist count would need separate tracking)
  // For now, get their created listings if they're a seller, or just count
  let totalListings = 0;
  let activeListings = 0;

  if (user.role === "seller") {
    const listingCount = await listings.countDocuments({
      sellerId: ownerFilter,
    });
    const activeCount = await listings.countDocuments({
      sellerId: ownerFilter,
      status: "approved",
    });
    totalListings = listingCount;
    activeListings = activeCount;
  }

  // Order history
  const myOrders = await orders
    .find({
      $or: [{ buyerId: ownerFilter }, { sellerId: ownerFilter }],
    })
    .sort({ createdAt: -1 })
    .limit(10)
    .toArray();

  // Reviews written
  const reviewsCount = await db
    .collection("reviews")
    .countDocuments({ reviewerId: ownerFilter });

  // Account age
  const accountAgeDays = user.createdAt
    ? Math.floor((new Date().getTime() - user.createdAt.getTime()) / (1000 * 60 * 60 * 24))
    : 0;

  return {
    user: {
      name: user.name,
      email: user.email,
      role: user.role,
      isBanned: user.isBanned,
    },
    listings: {
      total: totalListings,
      active: activeListings,
    },
    orders: myOrders.length,
    reviewsWritten: reviewsCount,
    accountAgeDays,
  };
}
