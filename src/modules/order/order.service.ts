import { enrichAdminOrders } from "./order.admin-data.js";
import type { OrderPage } from "./order.pagination.js";
import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";
import { ServiceError } from "../../lib/http-error.js";
import type { OrderActor, OrderStatus } from "./order.model.js";
import { OrderRepository } from "./order.repository.js";
import { notificationService } from "../notification/notification.service.js";

function parseObjectId(value: string, label: string): ObjectId {
  if (!ObjectId.isValid(value)) {
    throw new ServiceError(400, "INVALID_ID", `Invalid ${label}`);
  }
  return new ObjectId(value);
}

function requireSeller(actor: OrderActor) {
  if (actor.role !== "seller") {
    throw new ServiceError(
      403,
      "SELLER_ONLY",
      "Only sellers can perform this action",
    );
  }
}

function requireBuyer(actor: OrderActor) {
  if (actor.role !== "user" && actor.role !== "seller") {
    throw new ServiceError(
      403,
      "BUYER_ONLY",
      "This action is not available for your account",
    );
  }
}

export class OrderService {
  async getMyOrders(actor: OrderActor, page?: OrderPage) {
    requireBuyer(actor);
    const buyerId = parseObjectId(actor.id, "user ID");
    const db = await connectDB();
    const repository = new OrderRepository(db);
    if (page)
      return repository.findPage(
        "buyerId",
        buyerId,
        page.page,
        page.limit,
        page.status,
      );
    const orders = await repository.findBuyerOrders(buyerId);
    return { orders, total: orders.length };
  }

  async getSellerOrders(actor: OrderActor, page?: OrderPage) {
    requireSeller(actor);
    const sellerId = parseObjectId(actor.id, "seller ID");
    const db = await connectDB();
    const repository = new OrderRepository(db);
    if (page)
      return repository.findPage(
        "sellerId",
        sellerId,
        page.page,
        page.limit,
        page.status,
      );
    const orders = await repository.findSellerOrders(sellerId);
    return { orders, total: orders.length };
  }

  async getOrderDetails(actor: OrderActor, id: string) {
    const orderId = parseObjectId(id, "order ID");

    // Admins can access any order
    if (actor.role === "admin") {
      const db = await connectDB();
      const repository = new OrderRepository(db);
      const order = await repository.findById(orderId);
      if (!order) {
        throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
      }
      return (await enrichAdminOrders([order], await connectDB()))[0];
    }

    const userId = parseObjectId(actor.id, "user ID");
    const db = await connectDB();
    const repository = new OrderRepository(db);
    const order = await repository.findDetailsForOwner(orderId, userId);
    if (!order) {
      throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
    }
    return order;
  }

  private async changeStatus(
    actor: OrderActor,
    id: string,
    ownerField: "buyerId" | "sellerId",
    currentStatus: OrderStatus,
    nextStatus: OrderStatus,
  ) {
    const orderId = parseObjectId(id, "order ID");
    const userId = parseObjectId(actor.id, "user ID");
    const db = await connectDB();
    const repository = new OrderRepository(db);

    const existingOrder = await repository.findByIdForOwner(orderId, userId);
    if (!existingOrder) {
      throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
    }

    if (existingOrder[ownerField].toString() !== userId.toString()) {
      throw new ServiceError(
        403,
        "ORDER_FORBIDDEN",
        "You are not allowed to update this order",
      );
    }

    // A buyer cannot cancel while a gateway session is pending or after money has been captured.
    // Paid-order cancellation must go through a separately verified refund workflow.
    if (
      nextStatus === "cancelled" &&
      (existingOrder.paymentStatus === "pending" ||
        existingOrder.paymentStatus === "paid")
    ) {
      throw new ServiceError(
        409,
        "ORDER_CANNOT_BE_CANCELLED",
        "This order has an active or successful payment. Contact support for payment assistance.",
      );
    }

    if (existingOrder.status !== currentStatus) {
      throw new ServiceError(
        409,
        "INVALID_STATUS_TRANSITION",
        `This order cannot move from ${existingOrder.status} to ${nextStatus}`,
      );
    }

    const updatedOrder = await repository.updateStatus(
      orderId,
      ownerField,
      userId,
      currentStatus,
      nextStatus,
      nextStatus === "cancelled"
        ? { paymentStatus: { $in: ["unpaid", "failed"] } }
        : {},
    );
    if (!updatedOrder) {
      throw new ServiceError(
        409,
        "ORDER_UPDATE_CONFLICT",
        "Order status changed. Please refresh and try again.",
      );
    }

    await notificationService.notifyOrderStatusChanged(
      {
        _id: updatedOrder._id,
        buyerId: updatedOrder.buyerId,
        sellerId: updatedOrder.sellerId,
        amount: updatedOrder.amount,
        status: updatedOrder.status,
        paymentStatus: updatedOrder.paymentStatus,
      },
      nextStatus,
    );

    return updatedOrder;
  }

  async createOrder(
    actor: OrderActor,
    listingId: ObjectId,
    shippingAddress: Record<string, unknown>,
  ) {
    requireBuyer(actor);
    const buyerId = parseObjectId(actor.id, "user ID");

    // Get listing details for price and seller
    const db = await connectDB();
    const repository = new OrderRepository(db);
    const listing = await db
      .collection("listings")
      .findOne({ _id: listingId }, { projection: { price: 1, sellerId: 1 } });

    if (!listing) {
      throw new ServiceError(404, "LISTING_NOT_FOUND", "Listing not found");
    }

    const sellerId = listing.sellerId;
    const amount = listing.price;

    // Create the order with paymentStatus: "unpaid" and status: "pending"
    const orderId = await repository.createOrder(
      buyerId,
      sellerId,
      listingId,
      amount,
      shippingAddress,
    );

    // Notify seller that a new order has been placed
    await notificationService.notifyOrderPlaced({
      _id: orderId,
      buyerId,
      sellerId,
      amount,
      status: "pending",
      paymentStatus: "unpaid",
    });

    return { orderId, amount };
  }

  async confirmOrder(actor: OrderActor, id: string) {
    requireSeller(actor);
    const orderId = parseObjectId(id, "order ID");
    const sellerId = parseObjectId(actor.id, "seller ID");
    const db = await connectDB();
    const repository = new OrderRepository(db);
    const order = await repository.findByIdForOwner(orderId, sellerId);

    if (!order || order.sellerId.toString() !== sellerId.toString()) {
      throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
    }
    if (order.paymentStatus !== "paid") {
      throw new ServiceError(
        409,
        "PAYMENT_REQUIRED",
        "An order can only be confirmed after successful server-side payment verification",
      );
    }
    if (order.status === "confirmed") return order;
    return this.changeStatus(actor, id, "sellerId", "pending", "confirmed");
  }

  async shipOrder(actor: OrderActor, id: string) {
    requireSeller(actor);
    const orderId = parseObjectId(id, "order ID");
    const sellerId = parseObjectId(actor.id, "seller ID");
    const db = await connectDB();
    const repository = new OrderRepository(db);
    const order = await repository.findByIdForOwner(orderId, sellerId);

    if (!order || order.sellerId.toString() !== sellerId.toString()) {
      throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
    }
    if (order.paymentStatus !== "paid") {
      throw new ServiceError(
        409,
        "PAYMENT_REQUIRED",
        "Order can only be shipped after payment is confirmed",
      );
    }
    if (order.status !== "confirmed") {
      throw new ServiceError(
        409,
        "INVALID_STATUS_TRANSITION",
        "Order must be confirmed before it can be shipped",
      );
    }
    return this.changeStatus(actor, id, "sellerId", "confirmed", "shipped");
  }

  async deliverOrder(actor: OrderActor, id: string) {
    requireBuyer(actor);
    const orderId = parseObjectId(id, "order ID");
    const buyerId = parseObjectId(actor.id, "user ID");
    const db = await connectDB();
    const repository = new OrderRepository(db);
    const order = await repository.findByIdForOwner(orderId, buyerId);

    if (!order || order.buyerId.toString() !== buyerId.toString()) {
      throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
    }
    if (order.paymentStatus !== "paid") {
      throw new ServiceError(
        409,
        "PAYMENT_REQUIRED",
        "Order can only be marked as delivered after payment is confirmed",
      );
    }
    if (order.status !== "shipped") {
      throw new ServiceError(
        409,
        "INVALID_STATUS_TRANSITION",
        "Order must be shipped before it can be marked as delivered",
      );
    }
    return this.changeStatus(actor, id, "buyerId", "shipped", "delivered");
  }

  async cancelOrder(actor: OrderActor, id: string) {
    requireBuyer(actor);
    return this.changeStatus(actor, id, "buyerId", "pending", "cancelled");
  }
}

export const orderService = new OrderService();
