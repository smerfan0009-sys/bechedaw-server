import { sendSuccess } from "../../lib/api-response.js";
import { orderService } from "./order.service.js";
function getParamId(value) {
    const id = Array.isArray(value) ? value[0] : value;
    if (!id) {
        throw new Error("Order ID is required.");
    }
    return id;
}
export async function getMyOrders(req, res, next) {
    try {
        const result = await orderService.getMyOrders({
            id: req.user.id,
            role: req.user.role,
        });
        return sendSuccess(res, result);
    }
    catch (error) {
        next(error);
    }
}
export async function getSellerOrders(req, res, next) {
    try {
        const result = await orderService.getSellerOrders({
            id: req.user.id,
            role: req.user.role,
        });
        return sendSuccess(res, result);
    }
    catch (error) {
        next(error);
    }
}
export async function getOrderDetails(req, res, next) {
    try {
        const order = await orderService.getOrderDetails({
            id: req.user.id,
            role: req.user.role,
        }, getParamId(req.params.id));
        return sendSuccess(res, order);
    }
    catch (error) {
        next(error);
    }
}
export async function confirmOrder(req, res, next) {
    try {
        const order = await orderService.confirmOrder({
            id: req.user.id,
            role: req.user.role,
        }, getParamId(req.params.id));
        return sendSuccess(res, order);
    }
    catch (error) {
        next(error);
    }
}
export async function shipOrder(req, res, next) {
    try {
        const order = await orderService.shipOrder({
            id: req.user.id,
            role: req.user.role,
        }, getParamId(req.params.id));
        return sendSuccess(res, order);
    }
    catch (error) {
        next(error);
    }
}
export async function deliverOrder(req, res, next) {
    try {
        const order = await orderService.deliverOrder({
            id: req.user.id,
            role: req.user.role,
        }, getParamId(req.params.id));
        return sendSuccess(res, order);
    }
    catch (error) {
        next(error);
    }
}
export async function cancelOrder(req, res, next) {
    try {
        const order = await orderService.cancelOrder({
            id: req.user.id,
            role: req.user.role,
        }, getParamId(req.params.id));
        return sendSuccess(res, order);
    }
    catch (error) {
        next(error);
    }
}
