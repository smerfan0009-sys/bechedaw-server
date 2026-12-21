import type { NextFunction, Request, Response } from "express";
import { sendSuccess, sendError } from "../../lib/api-response.js";
import {
  createListing,
  getListings,
  getListingById,
  updateListing,
  softDeleteListing,
} from "./listing.service.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";

function getParamId(params: { id: string } | { id: string[] }): string {
  return params.id[0];
}

function getParamSlug(params: { slug: string } | { slug: string[] }): string {
  return params.slug[0];
}

export async function handleCreateListing(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // Seller only, and must be approved
    if (!req.user || req.user.role !== "seller") {
      return sendError(res, 403, "FORBIDDEN", "Seller access required");
    }
    if (req.user.sellerStatus !== "approved") {
      return sendError(res, 403, "FORBIDDEN", "Seller account not approved");
    }

    const {
      title,
      description,
      price,
      condition,
      categoryId,
      images,
      location,
    } = req.body as {
      title: string;
      description: string;
      price: number;
      condition: "new" | "used" | "refurbished";
      categoryId: string;
      images?: string[];
      location: string;
    };

    const listing = await createListing(
      req.user.id,
      { title, description, price, condition, categoryId, images, location },
      categoryId,
    );

    return sendSuccess(res, listing, 201);
  } catch (error) {
    next(error);
  }
}

export async function handleListListings(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const {
      category,
      minPrice,
      maxPrice,
      condition,
      sortBy,
      page,
      limit,
    } = req.query as {
      category?: string;
      minPrice?: number;
      maxPrice?: number;
      condition?: "new" | "used" | "refurbished";
      sortBy?: "price_asc" | "price_desc" | "created_at_desc";
      page?: string;
      limit?: string;
    };

    const filters = {
      categoryId: category,
      minPrice,
      maxPrice,
      condition,
      sortBy,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    };

    const result = await getListings(filters);

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

export async function handleGetListing(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { listingId } = req.params as { listingId: string };
    const listing = await getListingById(listingId);

    return sendSuccess(res, listing);
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateListing(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { listingId } = req.params as { listingId: string };

    // Seller can only update their own listings, admin can update any
    if (!req.user) {
      return sendError(res, 403, "FORBIDDEN", "Authentication required");
    }

    const isAdmin = req.user.role === "admin";
    const listing = await updateListing(
      listingId,
      req.body as any,
      req.user.id,
      req.user.role,
    );

    return sendSuccess(res, listing);
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteListing(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { listingId } = req.params as { listingId: string };

    if (!req.user) {
      return sendError(res, 403, "FORBIDDEN", "Authentication required");
    }

    const isAdmin = req.user.role === "admin";
    const result = await softDeleteListing(listingId, req.user.id, req.user.role);

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

export async function handleToggleFeatured(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { listingId } = req.params as { listingId: string };

    if (!req.user || req.user.role !== "admin") {
      return sendError(res, 403, "FORBIDDEN", "Admin access required");
    }

    const listing = await updateListing(
      listingId,
      { isFeatured: !req.body?.isFeatured },
      req.user.id,
      req.user.role,
    );

    return sendSuccess(res, listing);
  } catch (error) {
    next(error);
  }
}
