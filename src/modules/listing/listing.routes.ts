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

// Public routes - browse approved listings (rate-limited: 60/min)
// This rate limiter applies before the auth check so unauthenticated users
// browsing listings are also protected.
router.get("/", publicSearchRateLimiter, handleListListings);

// All listing routes require authentication
router.use(requireAuth);

// Admin listing management
router.get("/admin/all", requireRole("admin"), handleAdminListListings);

router.patch(
  "/:listingId/moderation",
  requireRole("admin"),
  handleModerateListing,
);

// Seller routes (create own listings, view own)
// These use requireApprovedSeller which checks both role and sellerStatus
// (blocks suspended, pending, rejected sellers). The controller also has
// defense-in-depth checks for sellerStatus.
router.post(
  "/",
  requireApprovedSeller,
  validateBody(createListingSchema),
  handleCreateListing,
);

router.get("/me", requireApprovedSeller, handleListMyListings);

// Public routes - browse approved listings
router.get("/:listingId", handleGetListing);

router.put(
  "/:listingId",
  validateBody(updateListingSchema),
  handleUpdateListing,
);

router.delete("/:listingId", handleDeleteListing);

router.patch(
  "/:listingId/toggle-featured",
  requireRole("admin"),
  handleToggleFeatured,
);

export default router;
