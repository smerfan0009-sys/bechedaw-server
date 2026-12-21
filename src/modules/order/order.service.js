import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";
import { ServiceError } from "../../lib/http-error.js";
import { OrderRepository } from "./order.repository.js";
function parseObjectId(value, label) {
    if (!ObjectId.isValid(value)) {
        throw new ServiceError(400, "INVALID_ID", `Invalid ${label}`);
    }
    return new ObjectId(value);
}
function requireSeller(actor) {
    if (actor.role !== "seller") {
        throw new ServiceError(403, "SELLER_ONLY", "Only sellers can perform this action");
    }
}
function requireBuyer(actor) {
    if (actor.role !== "user" && actor.role !== "seller") {
        throw new ServiceError(403, "BUYER_ONLY", "This action is not available for your account");
    }
}
export class OrderService {
    async getMyOrders(actor) {
        requireBuyer(actor);
        const buyerId = parseObjectId(actor.id, "user ID");
        const db = await connectDB();
        const repository = new OrderRepository(db);
        const orders = await repository.findBuyerOrders(buyerId);
        return {
            orders,
            total: orders.length,
        };
    }
    async getSellerOrders(actor) {
        requireSeller(actor);
        const sellerId = parseObjectId(actor.id, "seller ID");
        const db = await connectDB();
        const repository = new OrderRepository(db);
        const orders = await repository.findSellerOrders(sellerId);
        return {
            orders,
            total: orders.length,
        };
    }
    async getOrderDetails(actor, id) {
        const orderId = parseObjectId(id, "order ID");
        const userId = parseObjectId(actor.id, "user ID");
        const db = await connectDB();
        const repository = new OrderRepository(db);
        const order = await repository.findDetailsForOwner(orderId, userId);
        if (!order) {
            throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
        }
        return order;
    }
    async changeStatus(actor, id, ownerField, currentStatus, nextStatus) {
        const orderId = parseObjectId(id, "order ID");
        const userId = parseObjectId(actor.id, "user ID");
        const db = await connectDB();
        const repository = new OrderRepository(db);
        const existingOrder = await repository.findByIdForOwner(orderId, userId);
        if (!existingOrder) {
            throw new ServiceError(404, "ORDER_NOT_FOUND", "Order not found");
        }
        if (existingOrder[ownerField].toString() !== userId.toString()) {
            throw new ServiceError(403, "ORDER_FORBIDDEN", "You are not allowed to update this order");
        }
        if (existingOrder.status !== currentStatus) {
            throw new ServiceError(409, "INVALID_STATUS_TRANSITION", `This order cannot move from ${existingOrder.status} to ${nextStatus}`);
        }
        const updatedOrder = await repository.updateStatus(orderId, ownerField, userId, currentStatus, nextStatus);
        if (!updatedOrder) {
            throw new ServiceError(409, "ORDER_UPDATE_CONFLICT", "Order status changed. Please refresh and try again.");
        }
        return updatedOrder;
    }
    async confirmOrder(actor, id) {
        requireSeller(actor);
        return this.changeStatus(actor, id, "sellerId", "pending", "confirmed");
    }
    async shipOrder(actor, id) {
        requireSeller(actor);
        return this.changeStatus(actor, id, "sellerId", "confirmed", "shipped");
    }
    async deliverOrder(actor, id) {
        requireBuyer(actor);
        return this.changeStatus(actor, id, "buyerId", "shipped", "delivered");
    }
    async cancelOrder(actor, id) {
        requireBuyer(actor);
        return this.changeStatus(actor, id, "buyerId", "pending", "cancelled");
    }
}
export const orderService = new OrderService();
