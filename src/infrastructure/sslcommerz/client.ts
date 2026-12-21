import { ServiceError } from "../../lib/http-error.js";
import type {
  SslCommerzCredentials,
  SslCommerzSessionPayload,
  SslCommerzSessionResponse,
  SslCommerzTransactionQueryResponse,
  SslCommerzValidationResponse,
} from "./types.js";

const REQUEST_TIMEOUT_MS = 20_000;

export function getSslCommerzCredentials(): SslCommerzCredentials {
  const storeId = process.env.SSLCOMMERZ_STORE_ID?.trim();
  const storePassword = process.env.SSLCOMMERZ_STORE_PASSWORD?.trim();

  if (!storeId || !storePassword) {
    throw new ServiceError(
      503,
      "PAYMENT_GATEWAY_NOT_CONFIGURED",
      "SSLCommerz credentials are not configured on the server",
    );
  }

  return {
    storeId,
    storePassword,
    isLive: process.env.SSLCOMMERZ_IS_LIVE?.toLowerCase() === "true",
  };
}

function getBaseUrl(isLive: boolean): string {
  return isLive
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";
}

async function parseJsonResponse<T>(response: Response): Promise<T> {
  const body = await response.text();
  if (!response.ok) {
    throw new ServiceError(
      502,
      "PAYMENT_GATEWAY_ERROR",
      `SSLCommerz returned HTTP ${response.status}`,
    );
  }

  try {
    return JSON.parse(body) as T;
  } catch {
    throw new ServiceError(
      502,
      "INVALID_GATEWAY_RESPONSE",
      "SSLCommerz returned an invalid response",
    );
  }
}

export async function createSslCommerzSession(
  payload: SslCommerzSessionPayload,
): Promise<SslCommerzSessionResponse> {
  const credentials = getSslCommerzCredentials();
  const form = new URLSearchParams({
    ...payload,
    store_id: credentials.storeId,
    store_passwd: credentials.storePassword,
  });

  let response: Response;
  try {
    response = await fetch(
      `${getBaseUrl(credentials.isLive)}/gwprocess/v4/api.php`,
      {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: form,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
  } catch {
    throw new ServiceError(
      502,
      "PAYMENT_GATEWAY_UNAVAILABLE",
      "Could not connect to SSLCommerz. Please try again.",
    );
  }

  return parseJsonResponse<SslCommerzSessionResponse>(response);
}

export async function validateSslCommerzTransaction(
  validationId: string,
): Promise<SslCommerzValidationResponse> {
  const credentials = getSslCommerzCredentials();
  const query = new URLSearchParams({
    val_id: validationId,
    store_id: credentials.storeId,
    store_passwd: credentials.storePassword,
    format: "json",
  });

  let response: Response;
  try {
    response = await fetch(
      `${getBaseUrl(credentials.isLive)}/validator/api/validationserverAPI.php?${query}`,
      { method: "GET", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
    );
  } catch {
    throw new ServiceError(
      502,
      "PAYMENT_VALIDATION_UNAVAILABLE",
      "Could not verify the payment with SSLCommerz",
    );
  }

  return parseJsonResponse<SslCommerzValidationResponse>(response);
}

export async function querySslCommerzTransaction(
  transactionId: string,
): Promise<SslCommerzTransactionQueryResponse> {
  const credentials = getSslCommerzCredentials();
  const query = new URLSearchParams({
    tran_id: transactionId,
    store_id: credentials.storeId,
    store_passwd: credentials.storePassword,
    v: "1",
    format: "json",
  });

  let response: Response;
  try {
    response = await fetch(
      `${getBaseUrl(credentials.isLive)}/validator/api/merchantTransIDvalidationAPI.php?${query}`,
      { method: "GET", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
    );
  } catch {
    throw new ServiceError(
      502,
      "PAYMENT_QUERY_UNAVAILABLE",
      "Could not query the transaction status from SSLCommerz",
    );
  }

  return parseJsonResponse<SslCommerzTransactionQueryResponse>(response);
}
