import { ObjectId } from "mongodb";
import { connectDB } from "../../../config/db.js";

export async function adminPipeline() {
  const db = await connectDB();
  const users = db.collection("user");
  const categories = db.collection("categories");
  const listings = db.collection("listings");
  const orders = db.collection("orders");

  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const startOfLastYear = new Date(now.getFullYear() - 1, 0, 1);

  // Total counts
  const [totalUsers, totalSellers, totalListings, totalOrders] = await Promise.all([
    users.countDocuments({}),
    users.countDocuments({ role: "seller" }),
    listings.countDocuments({ status: "approved" }),
    orders.countDocuments({}),
  ]);

  // Revenue from completed orders
  const totalRevenue = await orders.aggregate([
    { $match: { status: "delivered" } },
    { $group: { _id: null, total: { $sum: "$amount" } } },
  ]).toArray();

  const revenue = totalRevenue.length > 0 ? totalRevenue[0].total : 0;

  // Growth comparisons
  const [usersThisYear, usersLastYear] = await Promise.all([
    users.countDocuments({ createdAt: { $gte: startOfYear } }),
    users.countDocuments({ createdAt: { $gte: startOfLastYear, $lt: startOfYear } }),
  ]);

  const [ordersThisYear, ordersLastYear] = await Promise.all([
    orders.countDocuments({ createdAt: { $gte: startOfYear } }),
    orders.countDocuments({ createdAt: { $gte: startOfLastYear, $lt: startOfYear } }),
  ]);

  // Top categories by listing count
  const topCategories = await listings.aggregate([
    { $match: { status: "approved" } },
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

  // Active sellers (those with approved status and recent activity)
  const activeSellers = await users.aggregate([
    { $match: { role: "seller", sellerStatus: "approved" } },
    {
      $lookup: {
        from: "orders",
        localField: "_id",
        foreignField: "sellerId",
        pipeline: [
          { $match: { status: "delivered" } },
          { $group: { _id: "$sellerId", orderCount: { $sum: 1 } } },
        ],
        as: "sellerOrders",
      },
    },
    {
      $project: {
        name: 1,
        email: 1,
        orderCount: {
          $size: "$sellerOrders",
        },
      },
    },
    { $sort: { orderCount: -1 } },
    { $limit: 10 },
  ]).toArray();

  return {
    totalUsers,
    totalSellers,
    totalListings,
    totalOrders,
    revenue,
    usersThisYear,
    usersLastYear,
    ordersThisYear,
    ordersLastYear,
    topCategories,
    activeSellers,
  };
}
