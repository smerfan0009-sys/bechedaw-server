import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { auth } from "../lib/auth.js";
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

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(" ");
  if (scheme?.toLowerCase() !== "bearer" || !token) return null;
  return token.trim();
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
      const user: AuthContextUser = {
        id: String(rawUser.id),
        email: String(rawUser.email ?? ""),
        name: String(rawUser.name ?? ""),
        role: normalizeRole(rawUser.role),
        sellerStatus:
          (rawUser.sellerStatus as SellerStatus | null | undefined) ?? null,
        isBanned: Boolean(rawUser.isBanned),
      };

      if (user.isBanned) {
        return res.status(403).json({
          success: false,
          error: {
            code: "FORBIDDEN",
            message: "Account is suspended or banned",
          },
        });
      }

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

    const { payload } = await jwtVerify(bearerToken, jwks, {
      issuer: authBaseUrl,
    });

    const userId =
      typeof payload.sub === "string" ? payload.sub : String(payload.id ?? "");
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { code: "UNAUTHORIZED", message: "Invalid token subject" },
      });
    }

    const user: AuthContextUser = {
      id: userId,
      email: typeof payload.email === "string" ? payload.email : "",
      name: typeof payload.name === "string" ? payload.name : "",
      role: normalizeRole(payload.role),
      sellerStatus:
        (payload.sellerStatus as SellerStatus | null | undefined) ?? null,
      isBanned: Boolean(payload.isBanned),
    };

    if (user.isBanned) {
      return res.status(403).json({
        success: false,
        error: { code: "FORBIDDEN", message: "Account is suspended or banned" },
      });
    }

    req.user = user;
    req.session = null;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: {
        code: "UNAUTHORIZED",
        message: "Invalid or expired session/token",
      },
    });
  }
}
