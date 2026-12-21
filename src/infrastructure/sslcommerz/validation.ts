import { ServiceError } from "../../lib/http-error.js";
import type { ExpectedPayment, SslCommerzValidationResponse } from "./types.js";

function toMinorUnits(value: number | string): number {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.round(amount * 100) : Number.NaN;
}

export function assertValidSslCommerzPayment(
  response: SslCommerzValidationResponse,
  expected: ExpectedPayment,
): void {
  const status = response.status?.toUpperCase();
  if (status !== "VALID" && status !== "VALIDATED") {
    throw new ServiceError(
      400,
      "PAYMENT_NOT_VALID",
      "SSLCommerz did not confirm this transaction as valid",
    );
  }

  if (response.tran_id !== expected.transactionId) {
    throw new ServiceError(
      400,
      "TRANSACTION_ID_MISMATCH",
      "The verified transaction does not match this order",
    );
  }

  if (
    toMinorUnits(response.amount ?? Number.NaN) !==
    toMinorUnits(expected.amount)
  ) {
    throw new ServiceError(
      400,
      "PAYMENT_AMOUNT_MISMATCH",
      "The verified payment amount does not match the order amount",
    );
  }

  const currency = (
    response.currency_type ??
    response.currency ??
    ""
  ).toUpperCase();
  if (currency !== expected.currency.toUpperCase()) {
    throw new ServiceError(
      400,
      "PAYMENT_CURRENCY_MISMATCH",
      "The verified payment currency does not match the order currency",
    );
  }
}
