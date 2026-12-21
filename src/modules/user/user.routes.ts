import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.js";
import {
  getMyProfile,
  updateMyProfile,
  getMyWishlistController,
  addToWishlistController,
  removeFromWishlistController,
} from "./user.controller.js";

const router = Router();

router.use(requireAuth);

router.get("/me", getMyProfile);
router.patch("/me", updateMyProfile);

router.get("/me/wishlist", getMyWishlistController);
router.post("/me/wishlist/:listingId", addToWishlistController);
router.delete("/me/wishlist/:listingId", removeFromWishlistController);

export const userRouter = router;
