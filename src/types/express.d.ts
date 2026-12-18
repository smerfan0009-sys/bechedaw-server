export type UserRole = "user" | "seller" | "admin";
export type SellerStatus = "pending" | "approved" | "rejected" | "suspended";

export interface AuthContextUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  sellerStatus?: SellerStatus | null;
  isBanned: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthContextUser;
      session?: Record<string, unknown> | null;
      requestId?: string;
    }
  }
}
