import { ObjectId, type Db, type Document } from "mongodb";

export async function enrichAdminOrders(orders: Document[], db: Db) {
  if (!orders.length) return [];
  const ids = (key: string) =>
    [...new Set(orders.map((o) => String(o[key] ?? "")))]
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));
  const [users, listings, payments] = await Promise.all([
    db
      .collection("user")
      .find({ _id: { $in: [...ids("buyerId"), ...ids("sellerId")] } })
      .project({ name: 1, email: 1, businessName: 1, image: 1 })
      .toArray(),
    db
      .collection("listings")
      .find({ _id: { $in: ids("listingId") } })
      .project({ title: 1, description: 1, images: 1, price: 1 })
      .toArray(),
    db
      .collection("payments")
      .find({ orderId: { $in: orders.map((o) => o._id) } })
      .project({
        orderId: 1,
        transactionId: 1,
        method: 1,
        status: 1,
        createdAt: 1,
        updatedAt: 1,
      })
      .toArray(),
  ]);
  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const listingMap = new Map(listings.map((l) => [String(l._id), l]));
  const paymentMap = new Map(payments.map((p) => [String(p.orderId), p]));
  return orders.map((o) => ({
    ...o,
    buyer: userMap.get(String(o.buyerId)) ?? null,
    seller: userMap.get(String(o.sellerId)) ?? null,
    listing: listingMap.get(String(o.listingId)) ?? null,
    payment: paymentMap.get(String(o._id)) ?? null,
  }));
}
