import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.js";
import {
  getMyProfile,
  updateMyProfile,
  getMyWishlistController,
  addToWishlistController,
  removeFromWishlistController,
} from "./user.controller.js";

import { requireApprovedSeller } from "../../middleware/require-approved-seller.js";
import { getSellerProfile, updateSellerProfile } from "./seller-profile.js";

const router = Router();

router.use(requireAuth);

router.get("/me", getMyProfile);
router.patch("/me", updateMyProfile);
router.get("/me/seller-profile", requireApprovedSeller, getSellerProfile);
router.patch("/me/seller-profile", requireApprovedSeller, updateSellerProfile);

router.get("/me/wishlist", getMyWishlistController);
router.post("/me/wishlist/:listingId", addToWishlistController);
router.delete("/me/wishlist/:listingId", removeFromWishlistController);

export const userRouter = router;

