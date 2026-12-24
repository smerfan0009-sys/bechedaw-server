import type { AuthContextUser } from "../../types/express.js";
import type { ListingDoc } from "./listing.model.js";
import { ServiceError } from "../../lib/http-error.js";
import { ObjectId } from "mongodb";

/**
 * Error codes for the listing guard.
 * These are string codes returned in API responses.
 */
export const ListingGuardErrorCode = {
  BANNED: "LISTING_BANNED",
  NOT_APPROVED: "LISTING_NOT_APPROVED",
  OWN_LISTING: "OWN_LISTING",
  LISTING_NOT_FOUND: "LISTING_NOT_FOUND",
  INVALID_ID: "INVALID_ID",
  UNAUTHENTICATED: "UNAUTHENTICATED",
} as const;

/**
 * Type guard for error codes (value-level).
 */
export type ListingGuardErrorCode =
  | typeof ListingGuardErrorCode.BANNED
  | typeof ListingGuardErrorCode.NOT_APPROVED
  | typeof ListingGuardErrorCode.OWN_LISTING
  | typeof ListingGuardErrorCode.LISTING_NOT_FOUND
  | typeof ListingGuardErrorCode.INVALID_ID
  | typeof ListingGuardErrorCode.UNAUTHENTICATED;

/**
 * Result of applying the listing guard.
 */
export type ListingGuardResult = {
  /** True if the user is allowed to perform the action. */
  allowed: boolean;
  /** Error code if not allowed, from ListingGuardErrorCode. */
  errorCode?: ListingGuardErrorCode;
  /** Human-readable message for the frontend/toast. */
  message: string;
  /** The listing that was checked (may be undefined if not found). */
  listing?: ListingDoc;
};

/**
 * Apply business rules for wishlist, order, and payment operations.
 *
 * Rules:
 * - Banned users cannot wishlist, order, or pay
 * - Admin can do anything
 * - Seller cannot wishlist/buy their own listing
 * - Only approved/active listings can be wishlisted or ordered
 * - Non-approved listings visible only to owner and admin
 * - A buyer with an order for a sold listing must still see it
 *
 * @param req Express request (must have req.user set by requireAuth)
 * @param listingId The listing ID string (24 hex chars ObjectId)
 * @returns {ListingGuardResult} with allowed/error info and the listing doc
 */
export async function applyListingGuardWithLoad(
  req: { user?: AuthContextUser; params?: { listingId: string } },
  listingId: string,
): Promise<ListingGuardResult> {
  // 1. Validate the ID format
  if (!ObjectId.isValid(listingId)) {
    return {
      allowed: false,
      errorCode: ListingGuardErrorCode.INVALID_ID,
      message: "Invalid listing ID",
    };
  }

  const user = req.user;

  // 2. If no user (guest), block wishlist/buy but allow browsing
  if (!user) {
    return {
      allowed: false,
      errorCode: ListingGuardErrorCode.UNAUTHENTICATED,
      message: "Authentication required",
    };
  }

  // 3. Check if user is banned
  if (user.isBanned === true) {
    return {
      allowed: false,
      errorCode: ListingGuardErrorCode.BANNED,
      message: "Your account is banned",
    };
  }

  // 4. Admin can do anything
  if (user.role === "admin") {
    return { allowed: true, message: "Allowed" };
  }

  // 5. Non-admin: look up the listing from DB
  let listing: ListingDoc | null = null;
  try {
    const db = await import("../../config/db.js").then((m) => m.connectDB());
    const listingsCollection = db.collection<ListingDoc>("listings");
    listing = await listingsCollection.findOne(
      { _id: new ObjectId(listingId) },
      {
        projection: {
          sellerId: 1,
          status: 1,
          isActive: 1,
        },
      },
    );
  } catch {
    // listing stays null
  }

  // 6. Listing not found
  if (!listing) {
    return {
      allowed: false,
      errorCode: ListingGuardErrorCode.LISTING_NOT_FOUND,
      message: "Listing not found",
    };
  }

  // 7. Seller cannot act on their own listing
  if (user.role === "seller" && listing.sellerId.toString() === user.id) {
    return {
      allowed: false,
      errorCode: ListingGuardErrorCode.OWN_LISTING,
      message: "You cannot wishlist or buy your own listing",
      listing,
    };
  }

  // 8. Check listing status — only approved/active can be wishlisted/ordered
  // "pending" listings are not yet approved, so block wishlist/buy for non-owners
  const isStatusPendingOrRejected =
    listing.status === "pending" || listing.status === "rejected";

  // A listing is approved for wishlisting/ordering if:
  // - status is "approved", OR
  // - status is "active", OR
  // - isActive is not false (truthy)
  const isListingApproved =
    listing.status === "approved" ||
    (!isStatusPendingOrRejected && listing.isActive !== false);

  // For non-owners, only approved/active listings are allowed
  if (!isListingApproved) {
    return {
      allowed: false,
      errorCode: ListingGuardErrorCode.NOT_APPROVED,
      message: "This listing is not yet approved and cannot be wishlisted or ordered",
      listing,
    };
  }

  // 9. Buyer with an order for this listing can still wishlist/order it
  // (the actual visibility in handleGetListing uses a separate check)

  return { allowed: true, message: "Allowed", listing };
}