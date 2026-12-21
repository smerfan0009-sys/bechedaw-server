import { Router } from "express";
import {
  handleCreateListing,
  handleListListings,
  handleGetListing,
  handleUpdateListing,
  handleDeleteListing,
  handleToggleFeatured,
} from "./listing.controller.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";

const router = Router();

// All listing routes require authentication
router.use(requireAuth);

// Seller routes (create own listings, view own)
router.post(
  "/",
  requireRole("seller"),
  handleCreateListing,
);

router.get(
  "/me",
  requireRole("seller"),
  handleListListings,
);

// Public routes - browse approved listings
router.get(
  "/",
  handleListListings,
);

router.get(
  "/:listingId",
  handleGetListing,
);

// Admin routes
router.put(
  "/:listingId",
  requireRole("admin"),
  handleUpdateListing,
);

router.delete(
  "/:listingId",
  requireRole("admin"),
  handleDeleteListing,
);

router.patch(
  "/:listingId/toggle-featured",
  requireRole("admin"),
  handleToggleFeatured,
);

export default router;
