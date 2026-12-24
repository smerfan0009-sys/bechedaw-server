import { ObjectId, type Db, type Filter } from "mongodb";
import type { OrderDoc, OrderStatus, ShippingAddress } from "./order.model.js";

export class OrderRepository {
  constructor(private readonly db: Db) {}

  private get orders() {
    return this.db.collection<OrderDoc>("orders");
  }

  async findBuyerOrders(buyerId: ObjectId) {
    const results = await this.orders
      .aggregate([
        { $match: { buyerId } },
        {
          $lookup: {
            from: "listings",
            let: { listingId: "$listingId" },
            pipeline: [
              { $match: { $expr: { $eq: ["$_id", "$$listingId"] } } },
              {
                $project: {
                  title: 1,
                  price: 1,
                },
              },
            ],
            as: "listing",
          },
        },
        { $unwind: { path: "$listing", preserveNullAndEmptyArrays: true } },
      ])
      .toArray();

    return results;
  }

  async findSellerOrders(sellerId: ObjectId) {
    return this.orders.find({ sellerId }).sort({ createdAt: -1 }).toArray();
  }

  async findPage(
    owner: "buyerId" | "sellerId",
    id: ObjectId,
    page: number,
    limit: number,
    status?: OrderStatus,
  ) {
    const filter: Filter<OrderDoc> = {
      [owner]: id,
      ...(status ? { status } : {}),
    };
    const [orders, total] = await Promise.all([
      this.orders
        .find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      this.orders.countDocuments(filter),
    ]);
    return { orders, total, page, limit };
  }

  async findById(orderId: ObjectId) {
    return this.orders.findOne({ _id: orderId });
  }

  async findByIdForOwner(orderId: ObjectId, userId: ObjectId) {
    return this.orders.findOne({
      _id: orderId,
      $or: [{ buyerId: userId }, { sellerId: userId }],
    });
  }

  async findDetailsForOwner(orderId: ObjectId, userId: ObjectId) {
    const results = await this.orders
      .aggregate([
        {
          $match: {
            _id: orderId,
            $or: [{ buyerId: userId }, { sellerId: userId }],
          },
        },
        {
          $lookup: {
            from: "listings",
            let: { listingId: "$listingId" },
            pipeline: [
              { $match: { $expr: { $eq: ["$_id", "$$listingId"] } } },
              {
                $project: {
                  title: 1,
                  description: 1,
                  images: 1,
                  price: 1,
                  condition: 1,
                  location: 1,
                  categoryId: 1,
                  status: 1,
                },
              },
            ],
            as: "listing",
          },
        },
        {
          $unwind: { path: "$listing", preserveNullAndEmptyArrays: true },
        },
        {
          $lookup: {
            from: "user",
            let: { sellerId: "$sellerId" },
            pipeline: [
              { $match: { $expr: { $eq: ["$_id", "$$sellerId"] } } },
              { $project: { name: 1, image: 1, businessName: 1, phone: 1 } },
            ],
            as: "seller",
          },
        },
        {
          $unwind: { path: "$seller", preserveNullAndEmptyArrays: true },
        },
        {
          $lookup: {
            from: "user",
            let: { buyerId: "$buyerId" },
            pipeline: [
              { $match: { $expr: { $eq: ["$_id", "$$buyerId"] } } },
              { $project: { name: 1, image: 1, phone: 1 } },
            ],
            as: "buyer",
          },
        },
        {
          $unwind: { path: "$buyer", preserveNullAndEmptyArrays: true },
        },
      ])
      .toArray();

    return results[0] ?? null;
  }

  async updateStatus(
    orderId: ObjectId,
    ownerField: "buyerId" | "sellerId",
    ownerId: ObjectId,
    currentStatus: OrderStatus,
    nextStatus: OrderStatus,
    extraFilter: Filter<OrderDoc> = {},
  ) {
    return this.orders.findOneAndUpdate(
      {
        _id: orderId,
        [ownerField]: ownerId,
        status: currentStatus,
        ...extraFilter,
      },
      {
        $set: {
          status: nextStatus,
          updatedAt: new Date(),
        },
      },
      { returnDocument: "after" },
    );
  }

  async createOrder(
    buyerId: ObjectId,
    sellerId: ObjectId,
    listingId: ObjectId,
    amount: number,
    shippingAddress: Record<string, unknown>,
  ) {
    const orderData = {
      buyerId,
      sellerId,
      listingId,
      amount,
      status: "pending",
      paymentStatus: "unpaid",
      shippingAddress,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const result = await this.orders.insertOne(orderData as any);
    return result.insertedId;
  }
}
