import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { ObjectId } from "mongodb";

import { getAuth } from "../lib/auth.js";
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

  if (scheme?.toLowerCase() !== "bearer" || !token) {
    return null;
  }

  return token;
}

/**
 * Better Auth user ID is stored as MongoDB ObjectId (_id).
 */
async function loadFreshUserState(userId: string) {
  if (!ObjectId.isValid(userId)) {
    return null;
  }

  const db = await connectDB();

  return db.collection("user").findOne(
    {
      _id: new ObjectId(userId),
    },
    {
      projection: {
        email: 1,
        name: 1,
        role: 1,
        sellerStatus: 1,
        isBanned: 1,
      },
    },
  );
}

function unauthorized(res: Response, message: string) {
  return res.status(401).json({
    success: false,
    error: {
      code: "UNAUTHORIZED",
      message,
    },
  });
}

function forbidden(res: Response) {
  return res.status(403).json({
    success: false,
    error: {
      code: "FORBIDDEN",
      message: "Account is suspended or banned",
    },
  });
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // 1. Primary authentication: Better Auth session
    const auth = await getAuth();
    const sessionData = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (sessionData?.user) {
      const rawUser = sessionData.user as Record<string, unknown>;
      const userId = String(rawUser.id ?? "");

      if (!userId) {
        return unauthorized(res, "Invalid session user ID");
      }

      const freshDoc = await loadFreshUserState(userId);

      // Never trust a session if its database user no longer exists.
      if (!freshDoc) {
        return unauthorized(res, "User no longer exists");
      }

      if (freshDoc.isBanned === true) {
        return forbidden(res);
      }

      const user: AuthContextUser = {
        id: freshDoc._id.toString(),
        email: String(freshDoc.email ?? rawUser.email ?? ""),
        name: String(freshDoc.name ?? rawUser.name ?? ""),
        role: normalizeRole(freshDoc.role),
        sellerStatus: normalizeSellerStatus(freshDoc.sellerStatus),
        isBanned: Boolean(freshDoc.isBanned),
      };

      req.user = user;
      req.session =
        (sessionData.session as Record<string, unknown> | null) ?? null;

      return next();
    }

    // 2. Fallback authentication: Better Auth JWT
    const bearerToken = extractBearerToken(req);

    if (!bearerToken) {
      return unauthorized(res, "Authentication required");
    }

    let payload: Awaited<ReturnType<typeof jwtVerify>>["payload"];

    try {
      ({ payload } = await jwtVerify(bearerToken, jwks, {
        issuer: authBaseUrl,
      }));
    } catch {
      return unauthorized(res, "Invalid or expired session/token");
    }

    const userId =
      typeof payload.sub === "string"
        ? payload.sub
        : typeof payload.id === "string"
          ? payload.id
          : "";

    if (!userId) {
      return unauthorized(res, "Invalid token subject");
    }

    const freshDoc = await loadFreshUserState(userId);

    if (!freshDoc) {
      return unauthorized(res, "User no longer exists");
    }

    if (freshDoc.isBanned === true) {
      return forbidden(res);
    }

    const user: AuthContextUser = {
      id: freshDoc._id.toString(),
      email: String(freshDoc.email ?? payload.email ?? ""),
      name: String(freshDoc.name ?? payload.name ?? ""),
      role: normalizeRole(freshDoc.role),
      sellerStatus: normalizeSellerStatus(freshDoc.sellerStatus),
      isBanned: Boolean(freshDoc.isBanned),
    };

    req.user = user;
    req.session = null;

    return next();
  } catch (err) {
    return next(err);
  }
}
