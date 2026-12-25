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
import {
  createCategorySchema,
  updateCategorySchema,
} from "./category.validation.js";
import { validateBody } from "../../middleware/validate.js";

const router = Router();

// Public routes - No authentication required
router.get("/", listCategories);
router.get("/:slug", getCategory);

// Admin-only routes - Authentication and authorization required
router.post(
  "/",
  requireAuth,
  requireRole("admin"),
  validateBody(createCategorySchema.shape.body),
  createCategory,
);

router.put(
  "/:slug",
  requireAuth,
  requireRole("admin"),
  validateBody(updateCategorySchema.shape.body),
  updateCategory,
);

router.delete("/:slug", requireAuth, requireRole("admin"), deleteCategory);

export default router;
