import type { ClientSession, Db, ObjectId } from "mongodb";
import type { PaymentDoc, PaymentStatus } from "./payment.model.js";

export class PaymentRepository {
  constructor(private readonly db: Db) {}

  private get payments() {
    return this.db.collection<PaymentDoc>("payments");
  }

  async create(payment: PaymentDoc, session?: ClientSession) {
    return this.payments.insertOne(payment, session ? { session } : {});
  }

  async findByTransactionId(transactionId: string, session?: ClientSession) {
    return this.payments.findOne(
      { transactionId },
      session ? { session } : {},
    );
  }

  async findByOrderAndStatus(
    orderId: ObjectId,
    status: PaymentStatus,
    session?: ClientSession,
  ) {
    return this.payments.findOne(
      { orderId, status },
      { sort: { createdAt: -1 }, ...(session ? { session } : {}) },
    );
  }

  async updatePendingOrFailed(
    transactionId: string,
    status: PaymentStatus,
    fields: Partial<PaymentDoc>,
    session?: ClientSession,
  ) {
    return this.payments.updateOne(
      { transactionId, status: { $in: ["pending", "failed"] } },
      { $set: { ...fields, status, updatedAt: new Date() } },
      session ? { session } : {},
    );
  }

  async updatePending(
    transactionId: string,
    status: PaymentStatus,
    fields: Partial<PaymentDoc>,
    session?: ClientSession,
  ) {
    return this.payments.updateOne(
      { transactionId, status: "pending" },
      { $set: { ...fields, status, updatedAt: new Date() } },
      session ? { session } : {},
    );
  }

  async findById(id: ObjectId) {
    return this.payments.findOne({ _id: id });
  }

  async findBuyerPayments(buyerId: ObjectId, limit = 100) {
    return this.payments
      .find({ buyerId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
  }

  async findSellerPayments(sellerId: ObjectId, limit = 100) {
    return this.payments
      .find({ sellerId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
  }

  async findAllPayments(limit = 100) {
    return this.payments
      .find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();
  }
}
