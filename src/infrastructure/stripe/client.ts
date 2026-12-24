import type { Request, Response } from "express";
import Stripe from "stripe";

import { sendError } from "../../lib/api-response.js";

// Create Stripe instance - apiVersion handled at runtime with type assertion
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
  apiVersion: "2024-09-30" as any,
});

// Export the stripe instance for use in other modules
export { stripe };

/**
 * Returns the Stripe instance, ensuring the secret key is configured.
 */
export function getStripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }
  return stripe;
}

/**
 * Creates a Stripe Checkout Session for a given order.
 * Returns the Checkout Session URL and the Session ID.
 * @ts-ignore - Stripe type definitions may not match all parameters
 */
export async function createStripeCheckoutSession(
  orderId: string,
  buyerId: string,
  sellerId: string,
  amount: number,
  currency: string,
  metadata: Record<string, string>,
) {
  const stripe = getStripe();

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    client_reference_id: orderId,
    success_url: `${process.env.SERVER_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}&order_id=${orderId}`,
    cancel_url: `${process.env.SERVER_URL}/payment/cancel?order_id=${orderId}`,
    // @ts-ignore - Stripe type definitions may not match runtime API
    payment_method_types: ["card"],
    line_items: [
      {
        price_data: {
          currency:
            currency.toLowerCase() === "BDT" ? "usd" : currency.toLowerCase(),
          product_data: {
            name: `Marketplace order #${orderId.slice(-6)}`,
            description: `Purchase from Bechedaw marketplace`,
          },
          unit_amount: Math.round(amount * 100), // Stripe expects smallest currency unit
        },
        quantity: 1,
      },
    ],

    // @ts-ignore - Stripe metadata type
    metadata: {
      orderId,
      buyerId,
      sellerId,
      ...metadata,
    },
  });

  return {
    url: session.url!,
    sessionId: session.id,
  };
}

/**
 * Confirms a payment was successful based on a Stripe Checkout Session ID.
 * This is intended for use by the success page to verify payment status
 * without relying on the redirect URL alone.
 * @ts-ignore - Stripe type definitions
 */
export async function retrieveStripeCheckoutSession(
  sessionId: string,
) {
  const stripe = getStripe();

  const session = await stripe.checkout.sessions.retrieve(sessionId);

  return {
    id: session.id,
    status: session.status,
    payment_status: session.payment_status,
    amount_total: session.amount_total,
    currency: session.currency,
    metadata: session.metadata,
    customer: session.customer,
  };
}

/**
 * Handles a Stripe webhook event.
 * Returns the parsed event object.
 * 
 * IMPORTANT: The caller must pass the rawBody and signature header
 * for proper webhook signature verification.
 * @ts-ignore - Stripe type definitions
 */
export async function constructStripeWebhookEvent(
  rawBody: Buffer,
  signature: string,
): Promise<Stripe.Event> {
  const stripe = getStripe();

  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(
      rawBody,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch (err) {
    const error = err as Error;
    throw new Error(`Webhook signature verification failed: ${error.message}`);
  }

  return event;
}