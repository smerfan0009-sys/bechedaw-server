import type { NextFunction, Request, Response } from "express";
import { ObjectId } from "mongodb";

import { sendSuccess, sendError } from "../../lib/api-response.js";
import {
  createListing,
  getListings,
  getListingById,
  updateListing,
  softDeleteListing,
} from "./listing.service.js";
import type { ListingDoc } from "./listing.model.js";
import { connectDB } from "../../config/db.js";

export async function handleCreateListing(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // Seller only, and must be approved (not suspended)
    if (!req.user || req.user.role !== "seller") {
      return sendError(res, 403, "FORBIDDEN", "Seller access required");
    }

    if (req.user.sellerStatus !== "approved") {
      if (req.user.sellerStatus === "suspended") {
        return sendError(
          res,
          403,
          "SELLER_SUSPENDED",
          "Seller account is suspended",
        );
      }

      if (req.user.sellerStatus === "rejected") {
        return sendError(
          res,
          403,
          "SELLER_REJECTED",
          "Seller account has been rejected",
        );
      }

      return sendError(
        res,
        403,
        "SELLER_NOT_APPROVED",
        "Seller account is not approved",
      );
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
      {
        title,
        description,
        price,
        condition,
        categoryId,
        images,
        location,
      },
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
      categoryId,
      minPrice,
      maxPrice,
      condition,
      sort,
      page,
      limit,
      query,
      title,
      description,
      location,
      isFeatured,
    } = req.query as {
      categoryId?: string;
      minPrice?: string;
      maxPrice?: string;
      condition?: "new" | "used" | "refurbished";
      sort?: "newest" | "popular" | "price_asc" | "price_desc";
      page?: string;
      limit?: string;
      query?: string;
      title?: string;
      description?: string;
      location?: string;
      isFeatured?: string;
    };

    // Convert price query parameters to numbers
    const minNum = minPrice !== undefined ? Number(minPrice) : undefined;
    const maxNum = maxPrice !== undefined ? Number(maxPrice) : undefined;

    // Map frontend sort to backend sortBy
    let sortBy: "price_asc" | "price_desc" | "created_at_desc" | undefined;

    if (sort === "price_asc") {
      sortBy = "price_asc";
    } else if (sort === "price_desc") {
      sortBy = "price_desc";
    } else if (sort === "newest") {
      sortBy = "created_at_desc";
    }

    // Parse featured filter from URL query string
    const featuredFilter =
      isFeatured === "true" ? true : isFeatured === "false" ? false : undefined;

    // Build filters for the listing service
    const filters: any = {
      categoryId: categoryId || undefined,
      minPrice: minNum,
      maxPrice: maxNum,
      condition: condition || undefined,
      sortBy,
      title: query || title,
      description: description || undefined,
      location: location || undefined,
      isFeatured: featuredFilter,
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
    };

    // Remove undefined values
    Object.keys(filters).forEach((key) => {
      if (filters[key] === undefined) {
        delete filters[key];
      }
    });

    const result = await getListings(filters);

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

export async function handleListMyListings(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return sendError(res, 401, "UNAUTHENTICATED", "Sign in required");
    }

    // Seller may view their own listings only if approved
    if (req.user.role === "seller" && req.user.sellerStatus !== "approved") {
      if (req.user.sellerStatus === "suspended") {
        return sendError(
          res,
          403,
          "SELLER_SUSPENDED",
          "Seller account is suspended",
        );
      }

      if (req.user.sellerStatus === "rejected") {
        return sendError(
          res,
          403,
          "SELLER_REJECTED",
          "Seller account has been rejected",
        );
      }

      return sendError(
        res,
        403,
        "SELLER_NOT_APPROVED",
        "Seller account is not approved",
      );
    }

    const { status, sortBy, page, limit } = req.query;

    const statuses = ["approved", "pending", "rejected"];

    const sorts = ["price_asc", "price_desc", "created_at_desc"] as const;

    const sort = sorts.find((value) => value === sortBy);

    const result = await getListings({
      sellerId: req.user.id,
      status:
        typeof status === "string" && statuses.includes(status)
          ? status
          : undefined,
      sortBy: sort,
      page: typeof page === "string" ? Number.parseInt(page, 10) || 1 : 1,
      limit: typeof limit === "string" ? Number.parseInt(limit, 10) || 20 : 20,
    });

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

    if (!ObjectId.isValid(listingId)) {
      return next();
    }

    const db = await connectDB();
    const listings = db.collection<ListingDoc>("listings");
    const _id = new ObjectId(listingId);

    const existing = await listings.findOne(
      { _id },
      {
        projection: {
          sellerId: 1,
          status: 1,
          isActive: 1,
          title: 1,
          price: 1,
        },
      },
    );

    if (!existing) {
      return next();
    }

    const isAdmin = req.user?.role === "admin";

    const isOwner =
      !!req.user?.id && String(existing.sellerId) === String(req.user.id);

    // Check whether the current user has an order for this listing
    const user = req.user!;
    let userHasOrder = false;

    try {
      const ordersCollection = db.collection("order");

      const hasOrder = await ordersCollection.findOne({
        listingId: _id,
        $or: [
          { buyerId: new ObjectId(user.id) },
          { sellerId: new ObjectId(user.id) },
        ],
      });

      userHasOrder = !!hasOrder;
    } catch {
      // Continue with normal visibility if order lookup fails
    }

    const isListingAvailable =
      existing.status === "approved" || existing.isActive !== false;

    const canView = isAdmin || isOwner || userHasOrder || isListingAvailable;

    if (!canView) {
      return sendError(res, 404, "LISTING_NOT_VISIBLE", "Listing not visible");
    }

    // Increment view count for ordinary visitors
    if (!isOwner && !isAdmin && !userHasOrder) {
      await listings.updateOne({ _id }, { $inc: { views: 1 } });
    }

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

    if (!req.user) {
      return sendError(res, 403, "FORBIDDEN", "Authentication required");
    }

    const isAdmin = req.user.role === "admin";

    // Admins can update any listing.
    // Sellers must be approved.
    if (!isAdmin && req.user.sellerStatus !== "approved") {
      if (req.user.sellerStatus === "suspended") {
        return sendError(
          res,
          403,
          "SELLER_SUSPENDED",
          "Seller account is suspended",
        );
      }

      if (req.user.sellerStatus === "rejected") {
        return sendError(
          res,
          403,
          "SELLER_REJECTED",
          "Seller account has been rejected",
        );
      }

      return sendError(
        res,
        403,
        "SELLER_NOT_APPROVED",
        "Seller account is not approved",
      );
    }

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

    // Admins can delete any listing.
    // Sellers must be approved.
    if (!isAdmin && req.user.sellerStatus !== "approved") {
      if (req.user.sellerStatus === "suspended") {
        return sendError(
          res,
          403,
          "SELLER_SUSPENDED",
          "Seller account is suspended",
        );
      }

      if (req.user.sellerStatus === "rejected") {
        return sendError(
          res,
          403,
          "SELLER_REJECTED",
          "Seller account has been rejected",
        );
      }

      return sendError(
        res,
        403,
        "SELLER_NOT_APPROVED",
        "Seller account is not approved",
      );
    }

    const result = await softDeleteListing(
      listingId,
      req.user.id,
      req.user.role,
    );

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

export async function handleAdminListListings(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user || req.user.role !== "admin") {
      return sendError(res, 403, "FORBIDDEN", "Admin access required");
    }

    const allowedStatuses = ["pending", "approved", "rejected"];

    const status =
      typeof req.query.status === "string" &&
      allowedStatuses.includes(req.query.status)
        ? req.query.status
        : undefined;

    const result = await getListings({
      adminView: true,
      status,
      title:
        typeof req.query.search === "string" ? req.query.search : undefined,
      page:
        typeof req.query.page === "string"
          ? Number.parseInt(req.query.page, 10) || 1
          : 1,
      limit:
        typeof req.query.limit === "string"
          ? Number.parseInt(req.query.limit, 10) || 20
          : 20,
    });

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

export async function handleModerateListing(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user || req.user.role !== "admin") {
      return sendError(res, 403, "FORBIDDEN", "Admin access required");
    }

    const { listingId } = req.params as { listingId: string };

    const { status, rejectionReason } = req.body as {
      status?: string;
      rejectionReason?: string;
    };

    if (status !== "approved" && status !== "rejected") {
      return sendError(
        res,
        400,
        "INVALID_LISTING_STATUS",
        "Status must be approved or rejected",
      );
    }

    if (
      status === "rejected" &&
      (!rejectionReason || !rejectionReason.trim())
    ) {
      return sendError(
        res,
        400,
        "REJECTION_REASON_REQUIRED",
        "A rejection reason is required",
      );
    }

    const listing = await updateListing(
      listingId,
      {
        status,
        ...(status === "rejected"
          ? { rejectionReason: rejectionReason!.trim() }
          : { rejectionReason: null }),
      },
      req.user.id,
      req.user.role,
    );

    return sendSuccess(res, listing);
  } catch (error) {
    next(error);
  }
}
