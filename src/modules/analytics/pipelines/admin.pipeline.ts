import { connectDB } from "../../../config/db.js";

const TIMEZONE = "Asia/Dhaka";
const DHAKA_OFFSET = 6 * 60 * 60 * 1000;

// Last 12 months (including the current one) in Bangladesh time
function lastTwelveMonths() {
  const local = new Date(Date.now() + DHAKA_OFFSET);
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  const months = Array.from({ length: 12 }, (_, i) =>
    new Date(Date.UTC(year, month - 11 + i, 1)).toISOString().slice(0, 7),
  );
  const start = new Date(Date.UTC(year, month - 11, 1) - DHAKA_OFFSET);
  return { months, start };
}

// Works whether createdAt is stored as a Date or an ISO string
function monthlyCount(start: Date) {
  return [
    {
      $addFields: {
        date: {
          $convert: {
            input: "$createdAt",
            to: "date",
            onError: null,
            onNull: null,
          },
        },
      },
    },
    { $match: { date: { $gte: start } } },
    {
      $group: {
        _id: {
          $dateToString: { format: "%Y-%m", date: "$date", timezone: TIMEZONE },
        },
        count: { $sum: 1 },
      },
    },
    { $sort: { _id: 1 } },
  ];
}

export async function adminPipeline() {
  const db = await connectDB();
  const users = db.collection("user");
  const listings = db.collection("listings");
  const orders = db.collection("orders");
  const { months, start } = lastTwelveMonths();

  const [
    userTotal,
    sellerGroups,
    listingGroups,
    orderTotals,
    listingMonths,
    orderMonths,
    topCategories,
    activeSellers,
  ] = await Promise.all([
    users.aggregate([{ $count: "count" }]).toArray(),
    users
      .aggregate([
        {
          $match: {
            role: "seller",
            sellerStatus: { $in: ["pending", "approved"] },
          },
        },
        { $group: { _id: "$sellerStatus", count: { $sum: 1 } } },
      ])
      .toArray(),
    listings
      .aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }])
      .toArray(),
    orders
      .aggregate([
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            revenue: {
              $sum: {
                $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$amount", 0],
              },
            },
          },
        },
      ])
      .toArray(),
    listings.aggregate(monthlyCount(start)).toArray(),
    orders.aggregate(monthlyCount(start)).toArray(),
    listings
      .aggregate([
        { $match: { status: { $in: ["approved", "active"] } } },
        { $group: { _id: "$categoryId", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: "categories",
            let: { categoryId: { $toString: "$_id" } },
            pipeline: [
              {
                $match: {
                  $expr: { $eq: [{ $toString: "$_id" }, "$$categoryId"] },
                },
              },
            ],
            as: "category",
          },
        },
        { $unwind: "$category" },
        { $project: { name: "$category.name", listingCount: "$count" } },
      ])
      .toArray(),
    users
      .aggregate([
        { $match: { role: "seller", sellerStatus: "approved" } },
        {
          $lookup: {
            from: "orders",
            let: { userId: { $toString: "$_id" } },
            pipeline: [
              {
                $match: {
                  status: "delivered",
                  $expr: { $eq: [{ $toString: "$sellerId" }, "$$userId"] },
                },
              },
            ],
            as: "sellerOrders",
          },
        },
        { $project: { name: 1, orderCount: { $size: "$sellerOrders" } } },
        { $sort: { orderCount: -1 } },
        { $limit: 10 },
      ])
      .toArray(),
  ]);

  const countOf = (
    groups: { _id?: unknown; count?: number }[],
    ...keys: string[]
  ) =>
    groups
      .filter((g) => keys.includes(String(g._id)))
      .reduce((sum, g) => sum + (g.count ?? 0), 0);

  const sellers = {
    pending: countOf(sellerGroups, "pending"),
    approved: countOf(sellerGroups, "approved"),
  };
  const listingStatus = {
    active: countOf(listingGroups, "approved", "active"),
    pending: countOf(listingGroups, "pending"),
    sold: countOf(listingGroups, "sold"),
  };

  return {
    totalUsers: userTotal[0]?.count ?? 0,
    totalSellers: sellers.pending + sellers.approved,
    totalListings:
      listingStatus.active + listingStatus.pending + listingStatus.sold,
    totalOrders: orderTotals[0]?.count ?? 0,
    revenue: orderTotals[0]?.revenue ?? 0,
    sellers,
    listings: listingStatus,
    monthlyTrends: months.map((month) => ({
      month,
      listings: countOf(listingMonths, month),
      orders: countOf(orderMonths, month),
    })),
    topCategories,
    activeSellers,
  };
}
