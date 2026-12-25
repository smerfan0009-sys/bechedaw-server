import { ObjectId, type ClientSession } from "mongodb";
import Stripe from "stripe";

import { env } from "../../config/env.js";
import { ServiceError } from "../../lib/http-error.js";
import { connectDB } from "../../config/db.js";
import { PaymentRepository } from "./payment.repository.js";
import { notificationService } from "../notification/notification.service.js";

import type {
  PaymentActor,
  PaymentDoc,
  PublicPayment,
} from "./payment.model.js";

const STRIPE_MAXIMUM_AMOUNT = 500000;

type OrderDocument = {
  _id: ObjectId;
  buyerId: ObjectId;
  sellerId: ObjectId;
  amount: number;
  status: string;
  paymentStatus: string;
  updatedAt?: Date;
};

function parseObjectId(value: string, label: string): ObjectId {
  if (!ObjectId.isValid(value)) {
    throw new ServiceError(400, "INVALID_ID", `Invalid ${label}`);
  }

  return new ObjectId(value);
}

function assertBuyer(actor: PaymentActor) {
  if (actor.role !== "user" && actor.role !== "seller") {
    throw new ServiceError(
      403,
      "BUYER_ONLY",
      "Only customers can initiate payments",
    );
  }
}

function getStripe(): Stripe {
  return new Stripe(env.STRIPE_SECRET_KEY);
}

function getStripeCurrency(): string {
  return env.STRIPE_CURRENCY;
}

function getFrontendUrl(): string {
  const url = new URL(env.CLIENT_URL);
  return url.origin;
}

function toMinorUnits(amount: number): number {
  if (
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > STRIPE_MAXIMUM_AMOUNT
  ) {
    throw new ServiceError(
      400,
      "INVALID_ORDER_AMOUNT",
      `Order amount must be greater than zero and cannot exceed ${STRIPE_MAXIMUM_AMOUNT}`,
    );
  }

  // This implementation assumes a two-decimal currency.
  if (Math.round(amount * 100) !== amount * 100) {
    throw new ServiceError(
      400,
      "INVALID_ORDER_AMOUNT",
      "Order amount cannot contain more than two decimal places",
    );
  }

  return Math.round(amount * 100);
}

function getPaymentIntentId(
  paymentIntent: string | Stripe.PaymentIntent | null,
): string | undefined {
  if (typeof paymentIntent === "string") {
    return paymentIntent;
  }

  return paymentIntent?.id;
}

function logStripeError(error: unknown) {
  const value =
    error && typeof error === "object"
      ? (error as Record<string, unknown>)
      : {};

  console.error("[STRIPE_PAYMENT_ERROR]", {
    type: value.type,
    code: value.code,
    decline_code: value.decline_code,
    message: value.message,
    param: value.param,
    statusCode: value.statusCode,
    requestId: value.requestId,
  });
}

function toPublicPayment(payment: PaymentDoc): PublicPayment {
  const { gatewayResponse: _gatewayResponse, ...safePayment } = payment;

  return safePayment;
}

function isServiceError(error: unknown): error is ServiceError {
  return error instanceof ServiceError;
}

function isTransactionUnsupportedError(error: unknown): boolean {
  const message =
    error && typeof error === "object" && "message" in error
      ? String((error as { message?: unknown }).message)
      : "";

  return (
    message.includes(
      "Transaction numbers are only allowed on a replica set member or mongos",
    ) || message.includes("does not support transactions")
  );
}

/**
 * Runs a DB callback inside a MongoDB transaction when supported (Atlas / Replica Set),
 * and gracefully falls back to non-transactional writes on standalone local MongoDB.
 */
async function runWithOptionalTransaction<T>(
  db: Awaited<ReturnType<typeof connectDB>>,
  work: (session?: ClientSession) => Promise<T>,
): Promise<T> {
  const mongoSession = db.client.startSession();

  try {
    let result!: T;
    await mongoSession.withTransaction(async () => {
      result = await work(mongoSession);
    });
    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      return work(undefined);
    }
    throw error;
  } finally {
    await mongoSession.endSession();
  }
}

async function completeCheckoutSession(stripeSession: Stripe.Checkout.Session) {
  if (stripeSession.payment_status !== "paid") {
    return {
      status: "payment_not_completed",
      sessionId: stripeSession.id,
      paymentStatus: stripeSession.payment_status,
    };
  }

  const metadata = stripeSession.metadata || {};
  const { orderId, buyerId, sellerId } = metadata;

  if (
    !orderId ||
    !buyerId ||
    !sellerId ||
    !ObjectId.isValid(orderId) ||
    !ObjectId.isValid(buyerId) ||
    !ObjectId.isValid(sellerId)
  ) {
    throw new ServiceError(
      400,
      "INVALID_PAYMENT_METADATA",
      "Stripe session metadata is missing or invalid",
    );
  }

  const orderObjectId = new ObjectId(orderId);
  const buyerObjectId = new ObjectId(buyerId);
  const sellerObjectId = new ObjectId(sellerId);

  const db = await connectDB();
  const orders = db.collection<OrderDocument>("orders");
  const paymentRepository = new PaymentRepository(db);

  const order = await orders.findOne({
    _id: orderObjectId,
    buyerId: buyerObjectId,
    sellerId: sellerObjectId,
  });

  if (!order) {
    throw new ServiceError(
      404,
      "ORDER_NOT_FOUND",
      "Order not found for this Stripe session",
    );
  }

  const currency = getStripeCurrency();
  const expectedAmount = toMinorUnits(Number(order.amount));

  if (
    stripeSession.currency?.toLowerCase() !== currency ||
    stripeSession.amount_total !== expectedAmount
  ) {
    throw new ServiceError(
      400,
      "PAYMENT_AMOUNT_MISMATCH",
      "Stripe payment amount or currency does not match the order",
    );
  }

  const paymentIntentId = getPaymentIntentId(stripeSession.payment_intent);

  await runWithOptionalTransaction(db, async (mongoSession) => {
    const existingPayment =
      await paymentRepository.findByStripeCheckoutSessionId(
        stripeSession.id,
        mongoSession,
      );

    if (!existingPayment) {
      throw new ServiceError(
        409,
        "PAYMENT_RECORD_NOT_FOUND",
        "No payment record matches this Stripe session",
      );
    }

    const existingPaid = await paymentRepository.findByOrderAndStatus(
      orderObjectId,
      "paid",
      mongoSession,
    );

    if (existingPaid) {
      if (existingPaid.stripeCheckoutSessionId !== stripeSession.id) {
        throw new ServiceError(
          409,
          "ORDER_ALREADY_PAID",
          "Another payment has already completed this order",
        );
      }
    } else if (existingPayment.status !== "paid") {
      const paymentUpdate = await paymentRepository.updatePendingOrFailed(
        stripeSession.id,
        "paid",
        {
          stripePaymentIntentId: paymentIntentId,
          gatewayResponse: {
            checkoutSessionId: stripeSession.id,
            paymentIntentId,
            paymentStatus: stripeSession.payment_status,
            currency: stripeSession.currency,
            amountTotal: stripeSession.amount_total,
          },
        },
        mongoSession,
      );

      if (paymentUpdate.modifiedCount !== 1) {
        const recheck = await paymentRepository.findByStripeCheckoutSessionId(
          stripeSession.id,
          mongoSession,
        );
        if (recheck?.status !== "paid") {
          throw new ServiceError(
            409,
            "PAYMENT_UPDATE_FAILED",
            "Unable to update payment record",
          );
        }
      }
    }

    const orderUpdate = await orders.updateOne(
      {
        _id: orderObjectId,
        buyerId: buyerObjectId,
        sellerId: sellerObjectId,
        paymentStatus: { $ne: "paid" },
      },
      {
        $set: {
          status: "confirmed",
          paymentStatus: "paid",
          updatedAt: new Date(),
        },
      },
      mongoSession ? { session: mongoSession } : undefined,
    );

    if (orderUpdate.modifiedCount !== 1 && order.paymentStatus !== "paid") {
      const currentOrder = await orders.findOne(
        { _id: orderObjectId },
        mongoSession ? { session: mongoSession } : undefined,
      );

      if (currentOrder?.paymentStatus !== "paid") {
        throw new ServiceError(
          409,
          "ORDER_PAYMENT_CONFLICT",
          "Order state changed while completing payment",
        );
      }
    }
  });

  const updatedPayment = await paymentRepository.findByStripeCheckoutSessionId(
    stripeSession.id,
  );

  const updatedOrder = (await orders.findOne({
    _id: orderObjectId,
  })) as OrderDocument | null;

  // Notify buyer and seller of successful payment (only if order exists)
  if (updatedOrder) {
    await notificationService.notifyPaymentStatusUpdated(
      {
        _id: updatedOrder._id,
        buyerId: updatedOrder.buyerId,
        sellerId: updatedOrder.sellerId,
        amount: updatedOrder.amount,
        status: updatedOrder.status,
        paymentStatus: updatedOrder.paymentStatus,
      },
      updatedOrder.paymentStatus,
    );
  }

  return {
    status: "paid",
    payment: updatedPayment ? toPublicPayment(updatedPayment) : null,
    order: updatedOrder,
  };
}

async function handleCompletedSession(sessionId: string) {
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  return completeCheckoutSession(session);
}

export const paymentService = {
  async createStripeCheckoutSession(actor: PaymentActor, orderIdValue: string) {
    let stripe: Stripe | undefined;
    let createdSessionId: string | undefined;

    try {
      assertBuyer(actor);

      const orderId = parseObjectId(orderIdValue, "order ID");
      const buyerId = parseObjectId(actor.id, "user ID");

      const db = await connectDB();
      const orders = db.collection<OrderDocument>("orders");
      const payments = new PaymentRepository(db);

      const order = await orders.findOne({
        _id: orderId,
        buyerId,
        status: "pending",
        paymentStatus: {
          $in: ["unpaid", "failed", "pending"],
        },
      });

      if (!order) {
        throw new ServiceError(
          404,
          "ORDER_NOT_FOUND",
          "Order not found or not payable",
        );
      }

      const existingPaid = await payments.findByOrderAndStatus(orderId, "paid");

      if (existingPaid) {
        throw new ServiceError(
          409,
          "ORDER_ALREADY_PAID",
          "This order is already paid",
        );
      }

      stripe = getStripe();

      const existingPending = await payments.findByOrderAndStatus(
        orderId,
        "pending",
      );

      if (existingPending?.stripeCheckoutSessionId) {
        let existingStripeSession: Stripe.Checkout.Session;

        try {
          existingStripeSession = await stripe.checkout.sessions.retrieve(
            existingPending.stripeCheckoutSessionId,
          );
        } catch (error) {
          logStripeError(error);

          throw new ServiceError(
            502,
            "STRIPE_SESSION_LOOKUP_FAILED",
            "Unable to verify the existing payment session. Please try again.",
          );
        }

        if (
          existingStripeSession.status === "open" &&
          existingStripeSession.url
        ) {
          return {
            url: existingStripeSession.url,
            sessionId: existingStripeSession.id,
            reusedSession: true,
            order,
            payment: toPublicPayment(existingPending),
          };
        }

        if (existingStripeSession.status === "complete") {
          if (existingStripeSession.payment_status === "paid") {
            await completeCheckoutSession(existingStripeSession);

            throw new ServiceError(
              409,
              "ORDER_ALREADY_PAID",
              "This order has already been paid",
            );
          }

          throw new ServiceError(
            409,
            "PAYMENT_PROCESSING",
            "This payment session is complete. Payment confirmation is being processed.",
          );
        }

        await payments.updatePending(existingPending.transactionId, "failed", {
          gatewayResponse: {
            reason: "checkout_session_expired",
            checkoutSessionId: existingPending.stripeCheckoutSessionId,
          },
        });
      } else if (existingPending) {
        await payments.updatePending(existingPending.transactionId, "failed", {
          gatewayResponse: {
            reason: "missing_checkout_session_id",
          },
        });
      }

      const amount = Number(order.amount);
      const amountInMinorUnits = toMinorUnits(amount);
      const currency = getStripeCurrency();
      const frontendUrl = getFrontendUrl();

      const metadata = {
        orderId: orderId.toString(),
        buyerId: buyerId.toString(),
        sellerId: order.sellerId.toString(),
      };

      const checkoutSession = await stripe.checkout.sessions.create({
        mode: "payment",
        client_reference_id: orderId.toString(),
        success_url:
          `${frontendUrl}/payment/success` +
          `?session_id={CHECKOUT_SESSION_ID}&order_id=${orderId.toString()}`,
        cancel_url: `${frontendUrl}/payment/cancel?order_id=${orderId.toString()}`,
        line_items: [
          {
            price_data: {
              currency,
              product_data: {
                name: "Marketplace order",
                description: "Purchase from Bechedaw marketplace",
              },
              unit_amount: amountInMinorUnits,
            },
            quantity: 1,
          },
        ],
        payment_intent_data: {
          metadata,
        },
        metadata,
      });

      createdSessionId = checkoutSession.id;

      if (!checkoutSession.url) {
        throw new Error("Stripe did not return a Checkout URL");
      }

      const now = new Date();

      const payment: PaymentDoc = {
        _id: new ObjectId(),
        orderId,
        buyerId,
        sellerId: order.sellerId,
        transactionId: `STRIPE${Date.now().toString(36).toUpperCase()}`,
        amount,
        method: "stripe",
        status: "pending",
        stripeCheckoutSessionId: checkoutSession.id,
        stripePaymentIntentId: getPaymentIntentId(
          checkoutSession.payment_intent,
        ),
        gatewayResponse: {},
        createdAt: now,
        updatedAt: now,
      };

      await runWithOptionalTransaction(db, async (mongoSession) => {
        const sessionOpt = mongoSession ? { session: mongoSession } : undefined;

        const freshOrder = await orders.findOne(
          {
            _id: orderId,
            buyerId,
            status: "pending",
            paymentStatus: {
              $in: ["unpaid", "failed", "pending"],
            },
          },
          sessionOpt,
        );

        if (!freshOrder) {
          throw new ServiceError(
            409,
            "ORDER_NOT_PAYABLE",
            "This order can no longer be paid",
          );
        }

        const paidPayment = await payments.findByOrderAndStatus(
          orderId,
          "paid",
          mongoSession,
        );

        if (paidPayment) {
          throw new ServiceError(
            409,
            "ORDER_ALREADY_PAID",
            "This order has already been paid",
          );
        }

        const reserved = await orders.updateOne(
          {
            _id: orderId,
            buyerId,
            status: "pending",
            paymentStatus: {
              $in: ["unpaid", "failed", "pending"],
            },
          },
          {
            $set: {
              paymentStatus: "pending",
              updatedAt: now,
            },
          },
          sessionOpt,
        );

        if (reserved.modifiedCount !== 1) {
          throw new ServiceError(
            409,
            "ORDER_PAYMENT_CONFLICT",
            "The order changed while payment was being initiated. Refresh and try again.",
          );
        }

        await payments.create(payment, mongoSession);
      });

      return {
        url: checkoutSession.url,
        sessionId: checkoutSession.id,
        reusedSession: false,
        order,
        payment: toPublicPayment(payment),
      };
    } catch (error) {
      if (isServiceError(error)) {
        throw error;
      }

      logStripeError(error);

      if (stripe && createdSessionId) {
        try {
          await stripe.checkout.sessions.expire(createdSessionId);
        } catch (expireError) {
          logStripeError(expireError);
        }
      }

      throw new ServiceError(
        502,
        "PAYMENT_SESSION_FAILED",
        "Unable to initialize Stripe payment. Please try again.",
      );
    }
  },

  async verifyStripeSession(actor: PaymentActor, sessionId: string) {
    assertBuyer(actor);

    if (!sessionId || !/^cs_(test|live)_[a-zA-Z0-9]+$/.test(sessionId)) {
      throw new ServiceError(
        400,
        "INVALID_SESSION_ID",
        "Invalid Stripe Checkout Session ID",
      );
    }

    const buyerId = parseObjectId(actor.id, "user ID");

    let session: Stripe.Checkout.Session;

    try {
      const stripe = getStripe();

      session = await stripe.checkout.sessions.retrieve(sessionId);
    } catch (error) {
      logStripeError(error);

      throw new ServiceError(
        502,
        "STRIPE_SESSION_LOOKUP_FAILED",
        "Unable to retrieve Stripe payment status",
      );
    }

    const metadata = session.metadata || {};

    if (
      !metadata.orderId ||
      !metadata.buyerId ||
      !metadata.sellerId ||
      !ObjectId.isValid(metadata.orderId) ||
      !ObjectId.isValid(metadata.buyerId) ||
      !ObjectId.isValid(metadata.sellerId)
    ) {
      throw new ServiceError(
        400,
        "INVALID_PAYMENT_METADATA",
        "Stripe session metadata is missing or invalid",
      );
    }

    /**
     * Ownership verification:
     * A buyer cannot verify another buyer's Stripe session.
     */
    if (metadata.buyerId !== actor.id) {
      throw new ServiceError(
        403,
        "PAYMENT_SESSION_ACCESS_DENIED",
        "You are not allowed to verify this payment session",
      );
    }

    const orderId = new ObjectId(metadata.orderId);
    const sellerId = new ObjectId(metadata.sellerId);

    const db = await connectDB();

    const orders = db.collection<OrderDocument>("orders");

    const order = await orders.findOne({
      _id: orderId,
      buyerId,
      sellerId,
    });

    if (!order) {
      throw new ServiceError(
        404,
        "ORDER_NOT_FOUND",
        "Order not found for this payment session",
      );
    }

    /**
     * The session must belong to the same order.
     */
    if (
      session.client_reference_id &&
      session.client_reference_id !== orderId.toString()
    ) {
      throw new ServiceError(
        409,
        "SESSION_ORDER_MISMATCH",
        "Stripe session does not match this order",
      );
    }

    /**
     * Do not trust the frontend's success URL.
     * Retrieve the actual payment status from Stripe.
     */
    let reconciliation: unknown = null;

    if (session.payment_status === "paid") {
      reconciliation = await completeCheckoutSession(session);
    }

    return {
      id: session.id,
      status: session.status,
      payment_status: session.payment_status,
      amount_total: session.amount_total,
      currency: session.currency,
      orderId: orderId.toString(),
      reconciliation,
    };
  },
  async processStripeWebhookEvent(rawBody: Buffer, signature: string) {
    const stripe = getStripe();

    let event: Stripe.Event;

    try {
      event = stripe.webhooks.constructEvent(
        rawBody,
        signature,
        env.STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      throw new ServiceError(
        400,
        "INVALID_WEBHOOK_SIGNATURE",
        "Webhook signature verification failed",
      );
    }

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const session = event.data.object as Stripe.Checkout.Session;
      return handleCompletedSession(session.id);
    }

    if (event.type === "payment_intent.payment_failed") {
      const paymentIntent = event.data.object as Stripe.PaymentIntent;
      const metadata = paymentIntent.metadata || {};

      const db = await connectDB();
      const payments = new PaymentRepository(db);
      const orders = db.collection("orders");

      const existingPayment = await payments.findByStripePaymentIntentId(
        paymentIntent.id,
      );

      let orderId: ObjectId | undefined;
      let updateResult;

      if (existingPayment) {
        orderId = existingPayment.orderId;

        updateResult = await payments.updateByStripePaymentIntentId(
          paymentIntent.id,
          "failed",
          {
            stripePaymentIntentId: paymentIntent.id,
            gatewayResponse: {
              status: "failed",
              paymentIntentId: paymentIntent.id,
              failureMessage: paymentIntent.last_payment_error?.message || null,
            },
          },
          ["pending"],
        );
      } else if (metadata.orderId && ObjectId.isValid(metadata.orderId)) {
        orderId = new ObjectId(metadata.orderId);

        updateResult = await payments.updatePendingByOrderId(orderId, {
          stripePaymentIntentId: paymentIntent.id,
          gatewayResponse: {
            status: "failed",
            paymentIntentId: paymentIntent.id,
            failureMessage: paymentIntent.last_payment_error?.message || null,
          },
        });
      }

      if (!orderId || !updateResult || updateResult.modifiedCount !== 1) {
        return {
          status: "payment_record_not_found",
          paymentIntentId: paymentIntent.id,
        };
      }

      await orders.updateOne(
        {
          _id: orderId,
          paymentStatus: "pending",
        },
        {
          $set: {
            paymentStatus: "failed",
            updatedAt: new Date(),
          },
        },
      );

      return {
        status: "failed",
        paymentIntentId: paymentIntent.id,
      };
    }

    if (event.type === "charge.refunded") {
      const charge = event.data.object as Stripe.Charge;
      const paymentIntentId = getPaymentIntentId(charge.payment_intent);

      if (!paymentIntentId) {
        return { status: "missing_payment_intent" };
      }

      const db = await connectDB();
      const payments = new PaymentRepository(db);

      const payment =
        await payments.findByStripePaymentIntentId(paymentIntentId);

      if (!payment) {
        return { status: "payment_not_found" };
      }

      const fullyRefunded = charge.amount_refunded >= charge.amount;
      const refundId = charge.refunds?.data?.[0]?.id || charge.id;

      const updateResult = await payments.updateByStripePaymentIntentId(
        paymentIntentId,
        fullyRefunded ? "refunded" : "paid",
        {
          refundId,
          ...(fullyRefunded ? { refundCompletedAt: new Date() } : {}),
          gatewayResponse: {
            ...payment.gatewayResponse,
            refundStatus: fullyRefunded ? "refunded" : "partially_refunded",
            chargeId: charge.id,
            amountRefunded: charge.amount_refunded,
            chargeAmount: charge.amount,
          },
        },
        ["paid"],
      );

      if (updateResult.modifiedCount !== 1) {
        return { status: "refund_already_processed" };
      }

      if (fullyRefunded) {
        await db.collection("orders").updateOne(
          {
            _id: payment.orderId,
            paymentStatus: "paid",
          },
          {
            $set: {
              status: "refunded",
              paymentStatus: "refunded",
              refundId,
              updatedAt: new Date(),
            },
          },
        );
      }

      return {
        status: fullyRefunded ? "refunded" : "partially_refunded",
        paymentId: payment._id.toString(),
      };
    }

    return { status: "ignored" as const };
  },

  async getMyPayments(actor: PaymentActor) {
    assertBuyer(actor);

    const buyerId = parseObjectId(actor.id, "user ID");
    const db = await connectDB();
    const repository = new PaymentRepository(db);

    const [payments, total] = await Promise.all([
      repository.findBuyerPayments(buyerId, 100),
      repository.countBuyerPayments(buyerId),
    ]);

    return {
      payments: payments.map(toPublicPayment),
      total,
    };
  },

  async getSellerPayments(actor: PaymentActor) {
    if (actor.role !== "seller") {
      throw new ServiceError(
        403,
        "SELLER_ONLY",
        "Only sellers can access seller payments",
      );
    }

    const sellerId = parseObjectId(actor.id, "seller ID");
    const db = await connectDB();
    const repository = new PaymentRepository(db);

    const [payments, total] = await Promise.all([
      repository.findSellerPayments(sellerId, 100),
      repository.countSellerPayments(sellerId),
    ]);

    return {
      payments: payments.map(toPublicPayment),
      total,
    };
  },

  async getAdminPayments(actor: PaymentActor) {
    if (actor.role !== "admin") {
      throw new ServiceError(
        403,
        "ADMIN_ONLY",
        "Only administrators can access all payments",
      );
    }

    const db = await connectDB();
    const repository = new PaymentRepository(db);

    const [payments, total] = await Promise.all([
      repository.findAllPayments(100),
      repository.countAllPayments(),
    ]);

    return {
      payments: payments.map(toPublicPayment),
      total,
    };
  },

  async getPaymentDetails(
    actor: PaymentActor,
    idValue: string,
  ): Promise<PublicPayment> {
    const paymentId = parseObjectId(idValue, "payment ID");

    const db = await connectDB();
    const repository = new PaymentRepository(db);

    const payment = await repository.findById(paymentId);

    if (!payment) {
      throw new ServiceError(404, "PAYMENT_NOT_FOUND", "Payment not found");
    }

    const isAdmin = actor.role === "admin";
    const isBuyer = payment.buyerId.toString() === actor.id;
    const isSeller =
      actor.role === "seller" && payment.sellerId.toString() === actor.id;

    if (!isAdmin && !isBuyer && !isSeller) {
      throw new ServiceError(
        403,
        "PAYMENT_ACCESS_DENIED",
        "You are not allowed to access this payment",
      );
    }

    return toPublicPayment(payment);
  },
};
