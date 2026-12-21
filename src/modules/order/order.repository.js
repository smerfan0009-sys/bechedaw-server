export class OrderRepository {
    db;
    constructor(db) {
        this.db = db;
    }
    get orders() {
        return this.db.collection("orders");
    }
    async findBuyerOrders(buyerId) {
        return this.orders.find({ buyerId }).sort({ createdAt: -1 }).toArray();
    }
    async findSellerOrders(sellerId) {
        return this.orders.find({ sellerId }).sort({ createdAt: -1 }).toArray();
    }
    async findByIdForOwner(orderId, userId) {
        return this.orders.findOne({
            _id: orderId,
            $or: [{ buyerId: userId }, { sellerId: userId }],
        });
    }
    async findDetailsForOwner(orderId, userId) {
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
                        {
                            $match: {
                                $expr: { $eq: ["$_id", "$$listingId"] },
                            },
                        },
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
                $unwind: {
                    path: "$listing",
                    preserveNullAndEmptyArrays: true,
                },
            },
            {
                $lookup: {
                    from: "user",
                    let: { sellerId: "$sellerId" },
                    pipeline: [
                        {
                            $match: {
                                $expr: { $eq: ["$_id", "$$sellerId"] },
                            },
                        },
                        {
                            $project: {
                                name: 1,
                                image: 1,
                                businessName: 1,
                                phone: 1,
                            },
                        },
                    ],
                    as: "seller",
                },
            },
            {
                $unwind: {
                    path: "$seller",
                    preserveNullAndEmptyArrays: true,
                },
            },
            {
                $lookup: {
                    from: "user",
                    let: { buyerId: "$buyerId" },
                    pipeline: [
                        {
                            $match: {
                                $expr: { $eq: ["$_id", "$$buyerId"] },
                            },
                        },
                        {
                            $project: {
                                name: 1,
                                image: 1,
                                phone: 1,
                            },
                        },
                    ],
                    as: "buyer",
                },
            },
            {
                $unwind: {
                    path: "$buyer",
                    preserveNullAndEmptyArrays: true,
                },
            },
        ])
            .toArray();
        return results[0] ?? null;
    }
    async updateStatus(orderId, ownerField, ownerId, currentStatus, nextStatus) {
        return this.orders.findOneAndUpdate({
            _id: orderId,
            [ownerField]: ownerId,
            status: currentStatus,
        }, {
            $set: {
                status: nextStatus,
                updatedAt: new Date(),
            },
        }, {
            returnDocument: "after",
        });
    }
}
