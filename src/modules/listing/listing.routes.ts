import { Router } from "express";

import {
  handleCreateListing,
  handleListListings,
  handleListMyListings,
  handleGetListing,
  handleUpdateListing,
  handleDeleteListing,
  handleToggleFeatured,
  handleAdminListListings,
  handleModerateListing,
} from "./listing.controller.js";

import { requireAuth } from "../../middleware/require-auth.js";

import {
  requireApprovedSeller,
  requireRole,
} from "../../middleware/require-approved-seller.js";

import { publicSearchRateLimiter } from "../../middleware/rate-limit.js";
import { validateBody } from "../../middleware/validate.js";

import {
  createListingSchema,
  updateListingSchema,
} from "./listing.validation.js";

const router = Router();

// ============================================
// PUBLIC ROUTES
// ============================================

// Browse listings without login
router.get("/", publicSearchRateLimiter, handleListListings);

// ============================================
// AUTHENTICATION REQUIRED
// All routes below require login
// ============================================

router.use(requireAuth);

// ============================================
// ADMIN ROUTES
// ============================================

// Admin: View all listings
router.get("/admin/all", requireRole("admin"), handleAdminListListings);

// Admin: Moderate listings
router.patch(
  "/:listingId/moderation",
  requireRole("admin"),
  handleModerateListing,
);

// Admin: Toggle featured listing
router.patch(
  "/:listingId/toggle-featured",
  requireRole("admin"),
  handleToggleFeatured,
);

// ============================================
// SELLER ROUTES
// ============================================

// Create listing (approved seller only)
router.post(
  "/",
  requireApprovedSeller,
  validateBody(createListingSchema),
  handleCreateListing,
);

// View own listings
router.get("/me", requireApprovedSeller, handleListMyListings);

// ============================================
// AUTHENTICATED LISTING ROUTES
// ============================================

// View listing details (login required)
router.get("/:listingId", handleGetListing);

// Update listing (owner or admin checked in service)
router.put(
  "/:listingId",
  validateBody(updateListingSchema),
  handleUpdateListing,
);

// Delete listing (owner or admin checked in service)
router.delete("/:listingId", handleDeleteListing);

export default router;
