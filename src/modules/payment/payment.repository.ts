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
    return this.payments.findOne({ transactionId }, session ? { session } : {});
  }

  async findByStripeCheckoutSessionId(
    sessionId: string,
    session?: ClientSession,
  ) {
    return this.payments.findOne(
      { stripeCheckoutSessionId: sessionId },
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
      {
        sort: { createdAt: -1 },
        ...(session ? { session } : {}),
      },
    );
  }

  async updatePendingOrFailed(
    transactionId: string,
    status: PaymentStatus,
    fields: Partial<PaymentDoc>,
    session?: ClientSession,
  ) {
    return this.payments.updateOne(
      {
        $or: [{ transactionId }, { stripeCheckoutSessionId: transactionId }],
        status: { $in: ["pending", "failed"] },
      },
      {
        $set: {
          ...fields,
          status,
          updatedAt: new Date(),
        },
      },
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
      {
        $or: [{ transactionId }, { stripeCheckoutSessionId: transactionId }],
        status: "pending",
      },
      {
        $set: {
          ...fields,
          status,
          updatedAt: new Date(),
        },
      },
      session ? { session } : {},
    );
  }

  async updatePendingByOrderId(orderId: ObjectId, fields: Partial<PaymentDoc>) {
    const payment = await this.payments.findOne(
      {
        orderId,
        status: "pending",
      },
      {
        sort: { createdAt: -1 },
      },
    );

    if (!payment) {
      return { matchedCount: 0, modifiedCount: 0 };
    }

    return this.payments.updateOne(
      {
        _id: payment._id,
        status: "pending",
      },
      {
        $set: {
          ...fields,
          status: "failed",
          updatedAt: new Date(),
        },
      },
    );
  }
  async updateByStripePaymentIntentId(
    paymentIntentId: string,
    status: PaymentStatus,
    fields: Partial<PaymentDoc>,
    allowedStatuses: PaymentStatus[],
    session?: ClientSession,
  ) {
    return this.payments.updateOne(
      {
        stripePaymentIntentId: paymentIntentId,
        status: { $in: allowedStatuses },
      },
      {
        $set: {
          ...fields,
          status,
          updatedAt: new Date(),
        },
      },
      session ? { session } : {},
    );
  }

  async findByStripePaymentIntentId(paymentIntentId: string) {
    return this.payments.findOne({
      stripePaymentIntentId: paymentIntentId,
    });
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

  async countBuyerPayments(buyerId: ObjectId) {
    return this.payments.countDocuments({ buyerId });
  }

  async countSellerPayments(sellerId: ObjectId) {
    return this.payments.countDocuments({ sellerId });
  }

  async countAllPayments() {
    return this.payments.countDocuments({});
  }
}
