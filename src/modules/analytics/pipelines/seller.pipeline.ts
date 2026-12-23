import { ObjectId } from "mongodb";
import { connectDB } from "../../../config/db.js";

export async function sellerPipeline(userId: string) {
  const db = await connectDB();
  const sellerId = new ObjectId(userId);
  const listings = db.collection("listings");
  const orders = db.collection("orders");
  const now = new Date();
  const trendStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
  const currentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const [listingResults, orderResults, user, ordersThisMonth, ordersLastMonth, topCategories] = await Promise.all([
    listings.aggregate([
      { $match: { sellerId } },
      { $facet: {
        statuses: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        active: [{ $match: { status: "approved", isActive: { $ne: false } } }, { $count: "count" }],
        recent: [
          { $sort: { createdAt: -1 } }, { $limit: 5 },
          { $project: { title: 1, price: 1, images: 1, status: 1, isActive: 1, createdAt: 1 } },
        ],
      } },
    ]).toArray(),
    orders.aggregate([
      { $match: { sellerId } },
      { $facet: {
        statuses: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
        revenue: [
          { $match: { status: "delivered", paymentStatus: "paid" } },
          { $group: { _id: null, total: { $sum: "$amount" } } },
        ],
        sold: [
          { $match: { status: "delivered" } },
          { $group: { _id: "$listingId" } }, { $count: "count" },
        ],
        recent: [
          { $sort: { createdAt: -1 } }, { $limit: 5 },
          { $lookup: { from: "listings", localField: "listingId", foreignField: "_id", as: "listing" } },
          { $project: { amount: 1, status: 1, paymentStatus: 1, listingId: 1, createdAt: 1,
            listingTitle: { $arrayElemAt: ["$listing.title", 0] } } },
        ],
        trend: [
          { $match: { createdAt: { $gte: trendStart }, status: "delivered", paymentStatus: "paid" } },
          { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$createdAt", timezone: "UTC" } },
            revenue: { $sum: "$amount" }, orders: { $sum: 1 } } },
          { $sort: { _id: 1 } },
        ],
      } },
    ]).toArray(),
    db.collection("user").findOne({ _id: sellerId }, { projection: { name: 1, email: 1, role: 1, sellerStatus: 1 } }),
    orders.countDocuments({ sellerId, createdAt: { $gte: currentMonth } }),
    orders.countDocuments({ sellerId, createdAt: { $gte: previousMonth, $lt: currentMonth } }),
    listings.aggregate([
      { $match: { sellerId, status: "approved" } },
      { $group: { _id: "$categoryId", count: { $sum: 1 } } },
      { $sort: { count: -1 } }, { $limit: 5 },
      { $lookup: { from: "categories", localField: "_id", foreignField: "_id", as: "category" } },
      { $unwind: "$category" },
      { $project: { name: "$category.name", listingCount: "$count" } },
    ]).toArray(),
  ]);

  const listing = listingResults[0];
  const order = orderResults[0];
  const listingStatuses: Record<string, number> = Object.fromEntries(
    (listing?.statuses ?? []).map((item: { _id: string; count: number }) => [item._id, item.count]),
  );
  const orderStatuses: Record<string, number> = Object.fromEntries(
    (order?.statuses ?? []).map((item: { _id: string; count: number }) => [item._id, item.count]),
  );
  return {
    user: user ? { name: user.name, email: user.email, role: user.role, sellerStatus: user.sellerStatus } : null,
    listings: {
      total: Object.values(listingStatuses).reduce((sum, count) => sum + count, 0),
      active: listing?.active[0]?.count ?? 0,
      pending: listingStatuses.pending ?? 0,
      rejected: listingStatuses.rejected ?? 0,
      sold: order?.sold[0]?.count ?? 0,
      statuses: listingStatuses,
    },
    orders: {
      total: Object.values(orderStatuses).reduce((sum, count) => sum + count, 0),
      pendingShipments: orderStatuses.confirmed ?? 0,
      statuses: orderStatuses,
    },
    revenue: order?.revenue[0]?.total ?? 0,
    monthlyGrowth: { ordersThisMonth, ordersLastMonth },
    topCategories,
    recentOrders: order?.recent ?? [],
    recentListings: listing?.recent ?? [],
    monthlyTrend: (order?.trend ?? []).map((item: { _id: string; revenue: number; orders: number }) => ({
      month: item._id, revenue: item.revenue, orders: item.orders,
    })),
  };
}
