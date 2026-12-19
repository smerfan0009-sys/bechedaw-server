export type UserRole = "user" | "seller" | "admin";
export type SellerStatus = "pending" | "approved" | "rejected";

export interface BechedawUserFields {
  role: UserRole;
  sellerStatus?: SellerStatus | null;
  phone?: string | null;
  address?: string | null;
  businessName?: string | null;
  businessDescription?: string | null;
  isBanned: boolean;
}
