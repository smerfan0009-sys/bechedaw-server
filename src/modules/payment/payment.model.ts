import type { ObjectId } from "mongodb";

export const PAYMENT_STATUSES = [
  "pending",
  "paid",
  "failed",
  "refunded",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];
export type PaymentMethod = "stripe";

export interface PaymentDoc {
  _id: ObjectId;
  orderId: ObjectId;
  buyerId: ObjectId;
  sellerId: ObjectId;
  transactionId: string;
  amount: number;
  method: PaymentMethod;
  status: PaymentStatus;
  /** Only allowlisted gateway fields are persisted here; never store card numbers or credentials. */
  gatewayResponse: Record<string, unknown>;
  valId?: string;
  bankTranId?: string;
  /** Stripe-specific fields */
  stripeCheckoutSessionId?: string;
  stripePaymentIntentId?: string;
  createdAt: Date;
  updatedAt: Date;
  /** Refund tracking fields - set when refund is initiated, cleared when provider confirms */
  refundId?: string;
  refundRequestedAt?: Date;
  refundCompletedAt?: Date;
}

export interface PaymentActor {
  id: string;
  role: string;
}

export type PublicPayment = Omit<PaymentDoc, "gatewayResponse">;
