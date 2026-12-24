import type { Request, Response, NextFunction } from "express";
import {
  getUserProfile,
  updateUserProfile,
  getMyWishlist,
  addToWishlist,
  removeFromWishlist,
} from "./user.service.js";

class BadRequestError extends Error {
  statusCode = 400;
  code = "INVALID_LISTING_ID";
}

function getListingIdParam(value: unknown): string {
  const raw = Array.isArray(value) ? value[0] : value;
  const listingId = typeof raw === "string" ? raw.trim() : "";

  if (!listingId) {
    throw new BadRequestError("Listing ID is required.");
  }

  return listingId;
}

export async function getMyProfile(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const profile = await getUserProfile(req.user!.id);

    if (!profile) {
      return res.status(404).json({
        success: false,
        error: {
          code: "USER_NOT_FOUND",
          message: "User profile not found",
        },
      });
    }

    return res.status(200).json({
      success: true,
      data: { user: profile },
    });
  } catch (error) {
    next(error);
  }
}

function isValidImageUrl(value: string): boolean {
  if (!value) return true;

  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export async function updateMyProfile(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { name, phone, address, image } = req.body ?? {};

    const normalizedName = typeof name === "string" ? name.trim() : "";
    const normalizedPhone = typeof phone === "string" ? phone.trim() : "";
    const normalizedAddress = typeof address === "string" ? address.trim() : "";
    const normalizedImage = typeof image === "string" ? image.trim() : "";

    if (normalizedName.length < 2 || normalizedName.length > 60) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_NAME",
          message: "Name must be between 2 and 60 characters",
        },
      });
    }

    if (typeof phone !== "string" || normalizedPhone.length > 20) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_PHONE",
          message: "Invalid phone number",
        },
      });
    }

    if (typeof address !== "string" || normalizedAddress.length > 200) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_ADDRESS",
          message: "Address must not exceed 200 characters",
        },
      });
    }

    if (
      typeof image !== "string" ||
      normalizedImage.length > 2048 ||
      !isValidImageUrl(normalizedImage)
    ) {
      return res.status(400).json({
        success: false,
        error: {
          code: "INVALID_IMAGE",
          message: "A valid image URL is required",
        },
      });
    }

    const user = await updateUserProfile(req.user!.id, {
      name: normalizedName,
      phone: normalizedPhone,
      address: normalizedAddress,
      image: normalizedImage,
    });

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: "USER_NOT_FOUND",
          message: "User profile not found",
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyWishlistController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const wishlist = await getMyWishlist(req.user!.id);

    return res.status(200).json({
      success: true,
      data: wishlist,
      error: null,
    });
  } catch (error) {
    next(error);
  }
}

export async function addToWishlistController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const listingId = getListingIdParam(
      req.params.listingId ?? req.body?.listingId,
    );
    const result = await addToWishlist(req.user!.id, listingId);

    return res.status(200).json({
      success: true,
      data: result,
      error: null,
    });
  } catch (error) {
    if (error instanceof BadRequestError) {
      return res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
    }
    next(error);
  }
}

export async function removeFromWishlistController(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const listingId = getListingIdParam(req.params.listingId);
    const result = await removeFromWishlist(req.user!.id, listingId);

    return res.status(200).json({
      success: true,
      data: result,
      error: null,
    });
  } catch (error) {
    if (error instanceof BadRequestError) {
      return res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
    }
    next(error);
  }
}
