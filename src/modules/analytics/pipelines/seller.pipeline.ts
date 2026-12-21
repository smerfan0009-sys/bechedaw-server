import { ObjectId } from "mongodb";
import { connectDB } from "../../../config/db.js";

export async function sellerPipeline(userId: string) {
  const db = await connectDB();
  const users = db.collection("user");
  const listings = db.collection("listings");
  const orders = db.collection("orders");

  // Get user info first
  const user = await users.findOne({ $or: [{ _id: new ObjectId(userId) }, { id: userId }] });
  if (!user) {
    throw new Error(`User not found: ${userId}`);
  }

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  // Total listings by status
  const [totalListings, activeListings, pendingListings, rejectedListings] = await Promise.all([
    listings.countDocuments({ sellerId: userId }),
    listings.countDocuments({ sellerId: userId, status: "approved" }),
    listings.countDocuments({ sellerId: userId, status: "pending" }),
    listings.countDocuments({ sellerId: userId, status: "rejected" }),
  ]);

  // Revenue from delivered orders
  const revenueResult = await orders.aggregate([
    { $match: { sellerId: userId, status: "delivered" } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]).toArray();

  const revenue = revenueResult.length > 0 ? revenueResult[0].total : 0;

  // Recent orders
  const recentOrders = await orders
    .find({ sellerId: userId })
    .sort({ createdAt: -1 })
    .limit(5)
    .toArray();

  // Monthly growth (current month vs previous month)
  const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const [currentMonthOrders, previousMonthOrders] = await Promise.all([
    orders.countDocuments({
      sellerId: userId,
      createdAt: { $gte: startOfCurrentMonth },
    }),
    orders.countDocuments({
      sellerId: userId,
      createdAt: { $gte: startOfLastMonth, $lt: startOfCurrentMonth },
    }),
  ]);

  // Top categories by listing count
  const topCategories = await listings.aggregate([
    { $match: { sellerId: userId, status: "approved" } },
    { $group: { _id: "$categoryId", count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 5 },
    {
      $lookup: {
        from: "categories",
        localField: "_id",
        foreignField: "_id",
        as: "category",
      },
    },
    { $unwind: "$category" },
    {
      $project: {
        name: "$category.name",
        listingCount: "$count",
      },
    },
  ]).toArray();

  return {
    user: {
      name: user.name,
      email: user.email,
      role: user.role,
      sellerStatus: user.sellerStatus,
    },
    listings: {
      total: totalListings,
      active: activeListings,
      pending: pendingListings,
      rejected: rejectedListings,
    },
    revenue,
    recentOrders,
    monthlyGrowth: {
      ordersThisMonth: currentMonthOrders,
      ordersLastMonth: previousMonthOrders,
    },
    topCategories,
  };
}
