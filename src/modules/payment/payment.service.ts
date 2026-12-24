import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { clientPromise, connectDB } from "../../config/db.js";
import { ServiceError } from "../../lib/http-error.js";
import {
  createSslCommerzSession,
  querySslCommerzTransaction,
  validateSslCommerzTransaction,
} from "../../infrastructure/sslcommerz/client.js";
import { assertValidSslCommerzPayment } from "../../infrastructure/sslcommerz/validation.js";
import type {
  SslCommerzSessionPayload,
  SslCommerzValidationResponse,
} from "../../infrastructure/sslcommerz/types.js";
import type { OrderDoc } from "../order/order.model.js";
import { PaymentRepository } from "./payment.repository.js";
import type {
  PaymentActor,
  PaymentDoc,
  PublicPayment,
} from "./payment.model.js";

const MINIMUM_AMOUNT = 10;
const MAXIMUM_AMOUNT = 500_000;

function parseObjectId(value: string, label: string): ObjectId {
  if (!ObjectId.isValid(value)) {
    throw new ServiceError(400, "INVALID_ID", `Invalid ${label}`);
  }
  return new ObjectId(value);
}

function firstString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value))
      return String(value);
  }
  return "";
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function toPublicPayment(payment: PaymentDoc): PublicPayment {
  const { gatewayResponse: _gatewayResponse, ...safePayment } = payment;
  return safePayment;
}

function safeGatewayResponse(
  response: SslCommerzValidationResponse,
): Record<string, unknown> {
  return {
    status: response.status,
    tran_id: response.tran_id,
    val_id: response.val_id,
    amount: response.amount,
    currency_type: response.currency_type,
    bank_tran_id: response.bank_tran_id,
    card_type: response.card_type,
    risk_level: response.risk_level,
    risk_title: response.risk_title,
  };
}

function getServerUrl(): string {
  const raw =
    process.env.SERVER_URL ||
    process.env.BETTER_AUTH_URL ||
    `http://localhost:${process.env.PORT || "4000"}`;
  return raw.replace(/\/$/, "");
}

function getClientUrl(): string {
  const raw = process.env.CLIENT_URL || "http://localhost:3000";
  return raw.replace(/\/$/, "");
}

function makeTransactionId(): string {
  return `BDW${Date.now().toString(36).toUpperCase()}${randomBytes(6).toString("hex").toUpperCase()}`;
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

function getMongoClient() {
  if (!clientPromise) {
    throw new ServiceError(
      500,
      "DATABASE_UNAVAILABLE",
      "Database client is not initialized",
    );
  }
  return clientPromise;
}

export class PaymentService {
  async initiatePayment(actor: PaymentActor, orderIdValue: string) {
    assertBuyer(actor);

    const orderId = parseObjectId(orderIdValue, "order ID");
    const buyerId = parseObjectId(actor.id, "user ID");
    const db = await connectDB();
    const orders = db.collection<OrderDoc>("orders");
    const payments = new PaymentRepository(db);

    const order = await orders.findOne({ _id: orderId, buyerId });
    if (!order) {
      throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
    }
    if (order.status !== "pending") {
      throw new ServiceError(
        409,
        "ORDER_NOT_PAYABLE",
        "Only pending orders can be paid",
      );
    }
    if (order.paymentStatus === "paid") {
      throw new ServiceError(
        409,
        "ORDER_ALREADY_PAID",
        "This order is already paid",
      );
    }

    const existingPending = await payments.findByOrderAndStatus(
      orderId,
      "pending",
    );
    if (existingPending) {
      const existingUrl = firstString(
        existingPending.gatewayResponse.GatewayPageURL,
      );
      if (existingUrl) {
        return {
          transactionId: existingPending.transactionId,
          gatewayUrl: existingUrl,
          reusedSession: true,
        };
      }
      throw new ServiceError(
        409,
        "PAYMENT_ALREADY_IN_PROGRESS",
        "A payment session is already being processed for this order",
      );
    }

    if (order.paymentStatus === "pending") {
      throw new ServiceError(
        409,
        "PAYMENT_ALREADY_IN_PROGRESS",
        "This order already has a pending payment attempt. Please contact support if it is stuck.",
      );
    }

    const amount = Number(order.amount);
    if (
      !Number.isFinite(amount) ||
      amount < MINIMUM_AMOUNT ||
      amount > MAXIMUM_AMOUNT
    ) {
      throw new ServiceError(
        400,
        "INVALID_ORDER_AMOUNT",
        `SSLCommerz supports order amounts from ${MINIMUM_AMOUNT} to ${MAXIMUM_AMOUNT} BDT`,
      );
    }

    const buyer = await db.collection("user").findOne({ _id: buyerId });
    if (!buyer) {
      throw new ServiceError(
        404,
        "BUYER_NOT_FOUND",
        "Customer account not found",
      );
    }

    const shipping = asRecord(order.shippingAddress);
    const name = firstString(
      shipping.fullName,
      shipping.name,
      buyer.name,
      buyer.email,
    );
    const email = firstString(buyer.email);

    const phone = firstString(
      shipping.phone,
      shipping.phoneNumber,
      buyer.phoneNumber,
      buyer.phone,
    );

    if (!phone) {
      throw new ServiceError(
        400,
        "SHIPPING_PHONE_REQUIRED",
        "A phone number is required in the order shipping details before payment",
      );
    }
    const address1 = firstString(
      shipping.addressLine1,
      shipping.address,
      shipping.streetAddress,
      shipping.street,
      shipping.fullAddress,
      "Dhaka",
    );
    const city = firstString(shipping.city, shipping.district, "Dhaka");
    const postcode = firstString(
      shipping.postcode,
      shipping.postalCode,
      shipping.zipCode,
      "1000",
    );
    const country = firstString(shipping.country, "Bangladesh");

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
      throw new ServiceError(
        400,
        "CUSTOMER_EMAIL_REQUIRED",
        "A valid customer email is required for SSLCommerz checkout",
      );
    }
    if (!phone) {
      throw new ServiceError(
        400,
        "SHIPPING_PHONE_REQUIRED",
        "A phone number is required in the order shipping details before payment",
      );
    }

    const listing = await db
      .collection("listings")
      .findOne(
        { _id: order.listingId },
        { projection: { title: 1, category: 1, categoryName: 1 } },
      );
    const productName = firstString(
      listing?.title,
      "Marketplace product",
    ).slice(0, 200);
    const productCategory = firstString(
      listing?.categoryName,
      listing?.category,
      "Marketplace",
    ).slice(0, 100);

    const transactionId = makeTransactionId();
    const now = new Date();
    const payment: PaymentDoc = {
      _id: new ObjectId(),
      orderId,
      buyerId,
      sellerId: order.sellerId,
      transactionId,
      amount,
      method: "sslcommerz",
      status: "pending",
      gatewayResponse: {},
      createdAt: now,
      updatedAt: now,
    };

    // Reserve the order and insert the payment attempt atomically. This prevents
    // two simultaneous requests from opening two independent checkout sessions.
    const mongoClient = await getMongoClient();
    const session = mongoClient.startSession();
    try {
      await session.withTransaction(async () => {
        const freshOrder = await orders.findOne(
          { _id: orderId, buyerId },
          { session },
        );
        if (!freshOrder || freshOrder.status !== "pending") {
          throw new ServiceError(
            409,
            "ORDER_NOT_PAYABLE",
            "This order can no longer be paid",
          );
        }
        if (freshOrder.paymentStatus === "paid") {
          throw new ServiceError(
            409,
            "ORDER_ALREADY_PAID",
            "This order is already paid",
          );
        }
        if (freshOrder.paymentStatus === "pending") {
          throw new ServiceError(
            409,
            "PAYMENT_ALREADY_IN_PROGRESS",
            "A payment session is already active for this order",
          );
        }

        const reserved = await orders.updateOne(
          {
            _id: orderId,
            buyerId,
            status: "pending",
            paymentStatus: { $in: ["unpaid", "failed"] },
          },
          { $set: { paymentStatus: "pending", updatedAt: now } },
          { session },
        );
        if (reserved.modifiedCount !== 1) {
          throw new ServiceError(
            409,
            "ORDER_PAYMENT_CONFLICT",
            "The order changed while payment was being initiated. Refresh and try again.",
          );
        }

        await payments.create(payment, session);
      });
    } finally {
      await session.endSession();
    }

    const serverUrl = getServerUrl();
    const gatewayPayload: SslCommerzSessionPayload = {
      total_amount: amount.toFixed(2),
      currency: "BDT",
      tran_id: transactionId,
      success_url: `${serverUrl}/api/payments/success`,
      fail_url: `${serverUrl}/api/payments/fail`,
      cancel_url: `${serverUrl}/api/payments/cancel`,
      ipn_url: `${serverUrl}/api/payments/ipn`,
      cus_name: name.slice(0, 50),
      cus_email: email.slice(0, 50),
      cus_add1: address1.slice(0, 50),
      cus_city: city.slice(0, 50),
      cus_postcode: postcode.slice(0, 30),
      cus_country: country.slice(0, 50),
      cus_phone: phone.slice(0, 20),
      ship_name: name.slice(0, 50),
      ship_add1: address1.slice(0, 50),
      ship_city: city.slice(0, 50),
      ship_postcode: postcode.slice(0, 50),
      ship_country: country.slice(0, 50),
      shipping_method: "YES",
      num_of_item: "1",
      product_name: productName,
      product_category: productCategory,
      product_profile: "physical-goods",
      value_a: orderId.toString(),
      value_b: transactionId,
    };

    try {
      const gatewayResponse = await createSslCommerzSession(gatewayPayload);
      const gatewayUrl = firstString(gatewayResponse.GatewayPageURL);
      if (gatewayResponse.status?.toUpperCase() !== "SUCCESS" || !gatewayUrl) {
        throw new ServiceError(
          502,
          "PAYMENT_SESSION_FAILED",
          firstString(
            gatewayResponse.failedreason,
            "SSLCommerz could not create a payment session",
          ),
        );
      }

      await db.collection<PaymentDoc>("payments").updateOne(
        { transactionId, status: "pending" },
        {
          $set: {
            gatewayResponse: {
              status: gatewayResponse.status,
              sessionkey: gatewayResponse.sessionkey,
              GatewayPageURL: gatewayUrl,
            },
            updatedAt: new Date(),
          },
        },
      );

      return { transactionId, gatewayUrl, reusedSession: false };
    } catch (error) {
      await this.markAttemptFailed(transactionId).catch(() => undefined);
      if (error instanceof ServiceError) throw error;
      throw new ServiceError(
        502,
        "PAYMENT_SESSION_FAILED",
        "Unable to initialize SSLCommerz payment. Please try again.",
      );
    }
  }

  async handleSuccessCallback(payload: unknown) {
    const body = asRecord(payload);
    const transactionId = firstString(body.tran_id);
    const validationId = firstString(body.val_id);

    if (!transactionId || !validationId) {
      throw new ServiceError(
        400,
        "INVALID_PAYMENT_CALLBACK",
        "SSLCommerz success callback is missing transaction details",
      );
    }

    return this.verifyAndComplete(transactionId, validationId);
  }

  async handleIpn(payload: unknown) {
    return this.handleSuccessCallback(payload);
  }

  async handleFailureOrCancelCallback(payload: unknown) {
    const body = asRecord(payload);
    const transactionId = firstString(body.tran_id);
    if (!transactionId) {
      throw new ServiceError(
        400,
        "INVALID_PAYMENT_CALLBACK",
        "SSLCommerz callback is missing the transaction ID",
      );
    }

    // Do not trust a browser POST to mark an attempt failed. Ask SSLCommerz
    // directly and only release the order when the gateway reports a terminal failure.
    const query = await querySslCommerzTransaction(transactionId);
    if (query.APIConnect !== "DONE") {
      throw new ServiceError(
        502,
        "PAYMENT_QUERY_FAILED",
        "SSLCommerz could not confirm the transaction status",
      );
    }

    const transaction = query.element?.find(
      (item) => item.tran_id === transactionId,
    );
    if (!transaction) {
      return { transactionId, status: "pending" as const };
    }

    const status = transaction.status?.toUpperCase();
    if (status === "VALID" || status === "VALIDATED") {
      if (!transaction.val_id) {
        throw new ServiceError(
          502,
          "MISSING_VALIDATION_ID",
          "SSLCommerz returned no validation ID",
        );
      }
      await this.verifyAndComplete(transactionId, transaction.val_id);
      return { transactionId, status: "paid" as const };
    }

    if (status === "FAILED" || status === "EXPIRED" || status === "CANCELLED") {
      await this.markAttemptFailed(transactionId);
      return { transactionId, status: "failed" as const };
    }

    return { transactionId, status: "pending" as const };
  }

  private async verifyAndComplete(transactionId: string, validationId: string) {
    const db = await connectDB();
    const repository = new PaymentRepository(db);
    const payment = await repository.findByTransactionId(transactionId);

    if (!payment) {
      throw new ServiceError(
        404,
        "PAYMENT_NOT_FOUND",
        "Payment transaction not found",
      );
    }
    if (payment.status === "paid") {
      return {
        transactionId,
        orderId: payment.orderId.toString(),
        status: "paid" as const,
      };
    }

    const gatewayResult = await validateSslCommerzTransaction(validationId);
    assertValidSslCommerzPayment(gatewayResult, {
      transactionId,
      amount: payment.amount,
      currency: "BDT",
    });
    if (gatewayResult.val_id && gatewayResult.val_id !== validationId) {
      throw new ServiceError(
        400,
        "VALIDATION_ID_MISMATCH",
        "SSLCommerz validation ID mismatch",
      );
    }

    const mongoClient = await getMongoClient();
    const session = mongoClient.startSession();
    try {
      await session.withTransaction(async () => {
        const currentPayment = await repository.findByTransactionId(
          transactionId,
          session,
        );
        if (!currentPayment) {
          throw new ServiceError(
            404,
            "PAYMENT_NOT_FOUND",
            "Payment transaction not found",
          );
        }
        if (currentPayment.status === "paid") return;

        const orders = db.collection<OrderDoc>("orders");
        const order = await orders.findOne(
          {
            _id: currentPayment.orderId,
            buyerId: currentPayment.buyerId,
            sellerId: currentPayment.sellerId,
          },
          { session },
        );
        if (!order) {
          throw new ServiceError(
            404,
            "ORDER_NOT_FOUND",
            "Related order not found",
          );
        }

        const anotherPaidPayment = await repository.findByOrderAndStatus(
          currentPayment.orderId,
          "paid",
          session,
        );
        if (
          anotherPaidPayment &&
          anotherPaidPayment.transactionId !== transactionId
        ) {
          throw new ServiceError(
            409,
            "ORDER_ALREADY_PAID",
            "A different transaction has already paid this order",
          );
        }

        if (
          order.paymentStatus === "paid" &&
          anotherPaidPayment?.transactionId === transactionId
        ) {
          await repository.updatePendingOrFailed(
            transactionId,
            "paid",
            {
              valId: validationId,
              bankTranId: firstString(gatewayResult.bank_tran_id) || undefined,
              gatewayResponse: safeGatewayResponse(gatewayResult),
            },
            session,
          );
          return;
        }

        if (
          order.status !== "pending" ||
          !["pending", "failed", "unpaid"].includes(order.paymentStatus)
        ) {
          throw new ServiceError(
            409,
            "ORDER_NOT_PAYABLE",
            "The order is no longer in a payable state",
          );
        }

        const orderUpdate = await orders.updateOne(
          {
            _id: currentPayment.orderId,
            status: "pending",
            paymentStatus: { $in: ["pending", "failed", "unpaid"] },
          },
          {
            $set: {
              status: "confirmed",
              paymentStatus: "paid",
              updatedAt: new Date(),
            },
          },
          { session },
        );
        if (orderUpdate.modifiedCount !== 1) {
          throw new ServiceError(
            409,
            "ORDER_PAYMENT_CONFLICT",
            "Order payment state changed during verification",
          );
        }

        const paymentUpdate = await repository.updatePendingOrFailed(
          transactionId,
          "paid",
          {
            valId: validationId,
            bankTranId: firstString(gatewayResult.bank_tran_id) || undefined,
            gatewayResponse: safeGatewayResponse(gatewayResult),
          },
          session,
        );
        if (paymentUpdate.modifiedCount !== 1) {
          throw new ServiceError(
            409,
            "PAYMENT_UPDATE_CONFLICT",
            "Payment state changed during verification",
          );
        }
      });
    } finally {
      await session.endSession();
    }

    return {
      transactionId,
      orderId: payment.orderId.toString(),
      status: "paid" as const,
    };
  }

  private async markAttemptFailed(transactionId: string) {
    const db = await connectDB();
    const repository = new PaymentRepository(db);
    const mongoClient = await getMongoClient();
    const session = mongoClient.startSession();

    try {
      await session.withTransaction(async () => {
        const payment = await repository.findByTransactionId(
          transactionId,
          session,
        );
        if (
          !payment ||
          payment.status === "paid" ||
          payment.status === "refunded" ||
          payment.status === "failed"
        ) {
          return;
        }

        const failedPayment = await repository.updatePending(
          transactionId,
          "failed",
          {
            gatewayResponse: {
              ...payment.gatewayResponse,
              terminalStatus: "FAILED",
            },
          },
          session,
        );
        if (failedPayment.modifiedCount !== 1) return;

        await db.collection<OrderDoc>("orders").updateOne(
          {
            _id: payment.orderId,
            status: "pending",
            paymentStatus: "pending",
          },
          { $set: { paymentStatus: "failed", updatedAt: new Date() } },
          { session },
        );
      });
    } finally {
      await session.endSession();
    }
  }

  async getMyPayments(actor: PaymentActor) {
    assertBuyer(actor);
    const buyerId = parseObjectId(actor.id, "user ID");
    const db = await connectDB();
    const payments = await new PaymentRepository(db).findBuyerPayments(buyerId);
    return { payments: payments.map(toPublicPayment), total: payments.length };
  }

  async getSellerPayments(actor: PaymentActor) {
    if (actor.role !== "seller") {
      throw new ServiceError(
        403,
        "SELLER_ONLY",
        "Only sellers can view seller payments",
      );
    }
    const sellerId = parseObjectId(actor.id, "seller ID");
    const db = await connectDB();
    const payments = await new PaymentRepository(db).findSellerPayments(
      sellerId,
    );
    return { payments: payments.map(toPublicPayment), total: payments.length };
  }

  async getAdminPayments(actor: PaymentActor) {
    if (actor.role !== "admin") {
      throw new ServiceError(
        403,
        "ADMIN_ONLY",
        "Only admins can view all payments",
      );
    }
    const db = await connectDB();
    const payments = await new PaymentRepository(db).findAllPayments();
    return { payments: payments.map(toPublicPayment), total: payments.length };
  }

  async getPaymentDetails(actor: PaymentActor, idValue: string) {
    const id = parseObjectId(idValue, "payment ID");
    const db = await connectDB();
    const payment = await new PaymentRepository(db).findById(id);
    if (!payment) {
      throw new ServiceError(404, "PAYMENT_NOT_FOUND", "Payment not found");
    }

    const isOwner =
      payment.buyerId.toString() === actor.id ||
      payment.sellerId.toString() === actor.id;
    if (actor.role !== "admin" && !isOwner) {
      throw new ServiceError(
        403,
        "PAYMENT_FORBIDDEN",
        "You cannot view this payment",
      );
    }

    return toPublicPayment(payment);
  }

  getClientResultUrl(
    status: "success" | "failed" | "pending",
    transactionId?: string,
  ) {
    const url = new URL("/payment/result", getClientUrl());
    url.searchParams.set("status", status);
    if (transactionId) url.searchParams.set("transactionId", transactionId);
    return url.toString();
  }
}

export const paymentService = new PaymentService();
