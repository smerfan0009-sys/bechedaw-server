import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "../types/express.js";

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
        error: {
          code: "FORBIDDEN",
          message: "Insufficient permissions",
          details: {
            requiredRoles: allowedRoles,
            currentRole: req.user.role,
          },
        },
      });
    }

    return next();
  };
}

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

  if (req.user.role !== "seller" || req.user.sellerStatus !== "approved") {
    return res.status(403).json({
      success: false,
      error: {
        code: "SELLER_NOT_APPROVED",
        message: "Approved seller account required",
        details: {
          role: req.user.role,
          sellerStatus: req.user.sellerStatus ?? null,
        },
      },
    });
  }

  return next();
}
