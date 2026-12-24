import { ObjectId, type ClientSession } from "mongodb";
import Stripe from "stripe";

import { ServiceError } from "../../lib/http-error.js";
import { connectDB } from "../../config/db.js";
import { PaymentRepository } from "./payment.repository.js";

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

function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new ServiceError(
      500,
      "STRIPE_NOT_CONFIGURED",
      "Stripe is not configured.",
    );
  }

  return new Stripe(secretKey);
}
function getStripeCurrency(): string {
  const currency = (process.env.STRIPE_CURRENCY || "bdt").toLowerCase();

  if (!/^[a-z]{3}$/.test(currency)) {
    throw new ServiceError(
      500,
      "INVALID_STRIPE_CURRENCY",
      "STRIPE_CURRENCY must be a valid three-letter currency code",
    );
  }

  return currency;
}

function getFrontendUrl(): string {
  const value = process.env.CLIENT_URL || process.env.NEXT_PUBLIC_APP_URL;

  if (!value) {
    throw new ServiceError(
      500,
      "PAYMENT_URL_NOT_CONFIGURED",
      "Client URL is not configured",
    );
  }

  try {
    const url = new URL(value);

    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new Error("Invalid protocol");
    }

    return url.origin;
  } catch {
    throw new ServiceError(
      500,
      "INVALID_PAYMENT_URL",
      "The configured client URL is invalid",
    );
  }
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

  const mongoSession: ClientSession = db.client.startSession();

  try {
    await mongoSession.withTransaction(async () => {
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

      // Prevent a different payment session from paying an already-paid order.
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
      } else {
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
          throw new ServiceError(
            409,
            "PAYMENT_UPDATE_FAILED",
            "Unable to update payment record",
          );
        }
      }

      // Update order idempotently. A repeated webhook should not fail
      // simply because the order was already confirmed by an earlier event.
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
        { session: mongoSession },
      );

      if (orderUpdate.modifiedCount !== 1 && order.paymentStatus !== "paid") {
        const currentOrder = await orders.findOne(
          { _id: orderObjectId },
          { session: mongoSession },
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
  } finally {
    await mongoSession.endSession();
  }

  const updatedPayment = await paymentRepository.findByStripeCheckoutSessionId(
    stripeSession.id,
  );

  const updatedOrder = await orders.findOne({
    _id: orderObjectId,
  });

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

      // FIX: "pending" must be included because this service reserves
      // the order by setting paymentStatus to pending.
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

          // Do not silently create another session when Stripe cannot
          // confirm the state of the existing session.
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

        // The old Checkout Session has expired.
        await payments.updatePending(existingPending.transactionId, "failed", {
          gatewayResponse: {
            reason: "checkout_session_expired",
            checkoutSessionId: existingPending.stripeCheckoutSessionId,
          },
        });
      } else if (existingPending) {
        // Repair an incomplete pending record before creating a new session.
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

        cancel_url:
          `${frontendUrl}/payment/cancel` + `?order_id=${orderId.toString()}`,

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

      const mongoSession = db.client.startSession();

      try {
        await mongoSession.withTransaction(async () => {
          const freshOrder = await orders.findOne(
            {
              _id: orderId,
              buyerId,
              status: "pending",
              paymentStatus: {
                $in: ["unpaid", "failed", "pending"],
              },
            },
            { session: mongoSession },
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
            { session: mongoSession },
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
      } finally {
        await mongoSession.endSession();
      }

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

  async getStripeSessionStatus(sessionId: string) {
    if (!sessionId || !/^cs_(test|live)_/.test(sessionId)) {
      throw new ServiceError(
        400,
        "INVALID_SESSION_ID",
        "Invalid Stripe Checkout Session ID",
      );
    }

    try {
      const stripe = getStripe();

      const session = await stripe.checkout.sessions.retrieve(sessionId);

      // Reconcile database if the customer returns before the webhook
      // has finished processing.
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
        expires_at: session.expires_at,
        reconciliation,
      };
    } catch (error) {
      if (isServiceError(error)) {
        throw error;
      }

      logStripeError(error);

      throw new ServiceError(
        502,
        "STRIPE_SESSION_LOOKUP_FAILED",
        "Unable to retrieve Stripe payment status",
      );
    }
  },

  async processStripeWebhookEvent(rawBody: Buffer, signature: string) {
    const stripe = getStripe();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!webhookSecret) {
      throw new ServiceError(
        500,
        "STRIPE_WEBHOOK_NOT_CONFIGURED",
        "Stripe webhook is not configured",
      );
    }

    let event: Stripe.Event;

    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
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

      // Retrieve the latest state from Stripe instead of trusting
      // an older event payload.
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
          { _id: payment.orderId },
          {
            $set: {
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
