import type { ObjectId } from "mongodb";

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
] as const;

// `pending` means a gateway checkout session has been reserved for this order.
export const PAYMENT_STATUSES = [
  "unpaid",
  "pending",
  "paid",
  "failed",
  "refunded",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface ShippingAddress {
  [key: string]: unknown;
}

export interface OrderDoc {
  _id: ObjectId;
  buyerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  amount: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  shippingAddress: ShippingAddress;
  createdAt: Date;
  updatedAt: Date;
  /** Refund tracking fields - set when refund is initiated, cleared when provider confirms */
  refundId?: string;
  refundRequestedAt?: Date;
  refundCompletedAt?: Date;
}

export interface OrderActor {
  id: string;
  role: string;
}
