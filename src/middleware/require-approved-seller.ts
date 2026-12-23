import type { NextFunction, Request, Response } from "express";
import type { UserRole, SellerStatus } from "../types/express.js";

export const VALID_SELLER_STATUSES: SellerStatus[] = [
  "pending",
  "approved",
  "rejected",
  "suspended",
];

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Authentication required" },
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Insufficient permissions",
          details: { requiredRoles: allowedRoles, currentRole: req.user.role } },
      });
    }

    return next();
  };
}

/**
 * Valid seller status values.
 * approved: seller may create/edit their own listings.
 * suspended: seller may NOT create/edit listings, but retains buyer functionality.
 * pending/rejected: seller applications that are not yet approved or were rejected.
 */

/**
 * Middleware that requires an approved (non-suspended) seller account.
 *
 * - Confirms the user has the "seller" role.
 * - Confirms the sellerStatus is "approved" (not suspended, pending, or rejected).
 * - Returns a 403 with a specific error code for each non-approved state.
 */
export function requireApprovedSeller(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      error: { code: "UNAUTHORIZED", message: "Authentication required" },
    });
  }

  // Reject if not a seller role
  if (req.user.role !== "seller") {
    return res.status(403).json({
      success: false,
      error: {
        code: "SELLER_NOT_APPROVED",
        message: "Approved seller account required",
        details: { role: req.user.role, sellerStatus: req.user.sellerStatus ?? null },
      },
    });
  }

  // Reject if seller status is not approved (includes suspended, pending, rejected)
  if (req.user.sellerStatus !== "approved") {
    const code = req.user.sellerStatus === "suspended"
      ? "SELLER_SUSPENDED"
      : req.user.sellerStatus === "rejected"
        ? "SELLER_REJECTED"
        : "SELLER_NOT_APPROVED";
    return res.status(403).json({
      success: false,
      error: {
        code,
        message: req.user.sellerStatus === "suspended"
          ? "Seller account is suspended" :
          req.user.sellerStatus === "rejected"
            ? "Seller account has been rejected" :
            "Seller account is not approved",
        details: { role: req.user.role, sellerStatus: req.user.sellerStatus ?? null },
      },
    });
  }

  return next();
}