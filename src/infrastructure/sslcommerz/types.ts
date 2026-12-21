export interface SslCommerzCredentials {
  storeId: string;
  storePassword: string;
  isLive: boolean;
}

export type SslCommerzSessionPayload = Record<string, string>;

export interface SslCommerzSessionResponse {
  status?: string;
  APIConnect?: string;
  sessionkey?: string;
  GatewayPageURL?: string;
  failedreason?: string;
  [key: string]: unknown;
}

export interface SslCommerzValidationResponse {
  status?: string;
  tran_id?: string;
  val_id?: string;
  amount?: string;
  currency?: string;
  currency_type?: string;
  bank_tran_id?: string;
  card_type?: string;
  risk_level?: string;
  risk_title?: string;
  APIConnect?: string;
  [key: string]: unknown;
}

export interface SslCommerzTransactionQueryResponse {
  APIConnect?: string;
  no_of_trans_found?: number;
  element?: SslCommerzValidationResponse[];
  [key: string]: unknown;
}

export interface ExpectedPayment {
  transactionId: string;
  amount: number;
  currency: "BDT";
}
