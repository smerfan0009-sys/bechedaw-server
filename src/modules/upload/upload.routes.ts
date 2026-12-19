import { Router } from "express";
import { uploadController } from "./upload.controller";
import {
  validateAvatarUpload,
  validateListingImagesUpload,
} from "./upload.validation";
// লগইন করা সেলারদের লিস্টিং ইমেজ আপলোডের জন্য আপনার মিডলওয়্যার ইম্পোর্ট করতে পারেন:
// import { requireAuth } from "../../middleware/require-auth";

const router = Router();

// ১. পাবলিক রাউট (রেজিস্ট্রেশনের সময় প্রোফাইল ছবি আপলোডের জন্য)
router.post("/avatar", validateAvatarUpload, uploadController.uploadAvatar);

// ২. প্রোটেক্টেড রাউট (ভবিষ্যতে প্রোডাক্ট লিস্টিংয়ের একাধিক ছবি আপলোডের জন্য)
// প্রোডাকশনে এখানে requireAuth মিডলওয়্যার যোগ করে দেবেন
router.post(
  "/listings",
  validateListingImagesUpload,
  uploadController.uploadListingImages,
);

export const uploadRoutes = router;
