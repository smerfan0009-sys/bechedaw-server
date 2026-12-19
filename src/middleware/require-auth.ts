import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { ObjectId } from "mongodb";
import { auth } from "../lib/auth.js";
import { connectDB } from "../config/db.js";
import type {
  AuthContextUser,
  SellerStatus,
  UserRole,
} from "../types/express.js";

const authBaseUrl = (
  process.env.BETTER_AUTH_URL || "http://localhost:4000"
).replace(/\/+$/, "");
const jwks = createRemoteJWKSet(new URL(`${authBaseUrl}/api/auth/jwks`));

function normalizeRole(role: unknown): UserRole {
  if (role === "admin" || role === "seller") return role;
  return "user";
}

function normalizeSellerStatus(status: unknown): SellerStatus | null {
  if (status === "pending" || status === "approved" || status === "rejected") {
    return status;
  }
  return null;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== "bearer" || !token) return null;
  return token;
}

async function loadFreshUserState(userId: string) {
  const db = await connectDB();
  const users = db.collection("users");
  const filter = ObjectId.isValid(userId)
    ? { $or: [{ _id: new ObjectId(userId) }, { id: userId }] }
    : { $or: [{ id: userId }, { _id: userId as unknown as ObjectId }] };

  return users.findOne(filter, {
    projection: { email: 1, name: 1, role: 1, sellerStatus: 1, isBanned: 1 },
  });
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // 1. Primary path: BetterAuth session cookie / headers
    const sessionData = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (sessionData?.user) {
      const rawUser = sessionData.user as Record<string, unknown>;
      const userId = String(rawUser.id);
      const freshDoc = await loadFreshUserState(userId);

      if (freshDoc && freshDoc.isBanned === true) {
        return res.status(403).json({
          success: false,
          error: {
            code: "FORBIDDEN",
            message: "Account is suspended or banned",
          },
        });
      }

      const user: AuthContextUser = {
        id: userId,
        email: String(freshDoc?.email ?? rawUser.email ?? ""),
        name: String(freshDoc?.name ?? rawUser.name ?? ""),
        role: normalizeRole(freshDoc?.role ?? rawUser.role),
        sellerStatus: normalizeSellerStatus(
          freshDoc?.sellerStatus ?? rawUser.sellerStatus,
        ),
        isBanned: Boolean(freshDoc?.isBanned ?? rawUser.isBanned),
      };

      req.user = user;
      req.session =
        (sessionData.session as Record<string, unknown> | null) ?? null;
      return next();
    }

    // 2. Fallback path: Bearer JWT verified against BetterAuth JWKS
    const bearerToken = extractBearerToken(req);
    if (!bearerToken) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Authentication required" },
      });
    }

    let payload: Awaited<ReturnType<typeof jwtVerify>>["payload"];
    try {
      ({ payload } = await jwtVerify(bearerToken, jwks, {
        issuer: authBaseUrl,
      }));
    } catch {
      return res.status(401).json({
        success: false,
        error: {
          code: "UNAUTHORIZED",
          message: "Invalid or expired session/token",
        },
      });
    }

    const userId =
      typeof payload.sub === "string" ? payload.sub : String(payload.id ?? "");
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Invalid token subject" },
      });
    }

    const freshDoc = await loadFreshUserState(userId);
    if (!freshDoc) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "User no longer exists" },
      });
    }

    if (freshDoc.isBanned === true) {
      return res.status(403).json({
        success: false,
        error: {
          code: "FORBIDDEN",
          message: "Account is suspended or banned",
        },
      });
    }

    const user: AuthContextUser = {
      id: String(freshDoc._id ?? userId),
      email: String(freshDoc.email ?? payload.email ?? ""),
      name: String(freshDoc.name ?? payload.name ?? ""),
      role: normalizeRole(freshDoc.role),
      sellerStatus: normalizeSellerStatus(freshDoc.sellerStatus),
      isBanned: false,
    };

    req.user = user;
    req.session = null;
    return next();
  } catch (err) {
    return next(err);
  }
}
