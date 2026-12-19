import { Router } from "express";
import { uploadController } from "./upload.controller.js";
import {
  validateAvatarUpload,
  validateListingImagesUpload,
} from "./upload.validation.js";
import { requireAuth } from "../../middleware/require-auth.js";

const router = Router();

// Public: Registration avatar upload
router.post("/avatar", validateAvatarUpload, uploadController.uploadAvatar);

// Protected: Profile avatar upload
router.post(
  "/profile-avatar",
  requireAuth,
  validateAvatarUpload,
  uploadController.uploadAvatar,
);

// Protected: Listing images upload
router.post(
  "/listings",
  requireAuth,
  validateListingImagesUpload,
  uploadController.uploadListingImages,
);

export const uploadRoutes = router;
