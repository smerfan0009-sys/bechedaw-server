import { Router } from "express";
import {
  createCategory,
  listCategories,
  getCategory,
  updateCategory,
  deleteCategory,
} from "./category.controller.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";
import { createCategorySchema, updateCategorySchema } from "./category.validation.js";
import { validateBody } from "../../middleware/validate.js";

const router = Router();

// All category routes require authentication
router.use(requireAuth);

// Admin-only routes
router.post(
  "/",
  requireRole("admin"),
  validateBody(createCategorySchema.shape.body),
  createCategory,
);

router.put(
  "/:slug",
  requireRole("admin"),
  validateBody(updateCategorySchema.shape.body),
  updateCategory,
);

router.delete(
  "/:slug",
  requireRole("admin"),
  deleteCategory,
);

// Public routes
router.get(
  "/",
  listCategories,
);

router.get(
  "/:slug",
  getCategory,
);

export default router;
