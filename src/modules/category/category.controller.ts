import type { NextFunction, Request, Response } from "express";
import { sendSuccess, sendError } from "../../lib/api-response.js";
import * as categoryService from "./category.service.js";
import { requireAuth } from "../../middleware/require-auth.js";
import { requireRole } from "../../middleware/require-role.js";

export async function createCategory(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    // Admin only
    if (!req.user || req.user.role !== "admin") {
      return sendError(res, 403, "FORBIDDEN", "Admin access required");
    }

    const { slug, name, image } = req.body as {
      slug: string;
      name: string;
      image: string;
    };

    const category = await categoryService.createCategory(slug, {
      name,
      image,
    });

    return sendSuccess(res, category, 201);
  } catch (error) {
    next(error);
  }
}

export async function listCategories(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const { isActive } = req.query as {
      isActive?: boolean;
    };
    const categories = await categoryService.getCategories({ isActive });

    return sendSuccess(res, categories);
  } catch (error) {
    next(error);
  }
}

export async function getCategory(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const slug = (req.params as { slug: string }).slug;
    const category = await categoryService.getCategoryBySlug(slug);

    if (!category) {
      return sendError(res, 404, "CATEGORY_NOT_FOUND", "Category not found");
    }

    return sendSuccess(res, category);
  } catch (error) {
    next(error);
  }
}

export async function updateCategory(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const slug = (req.params as { slug: string }).slug;

    // Admin only
    if (!req.user || req.user.role !== "admin") {
      return sendError(res, 403, "FORBIDDEN", "Admin access required");
    }

    const { name, image, isActive } = req.body as {
      name?: string;
      image?: string;
      isActive?: boolean;
    };

    const updated = await categoryService.updateCategory(slug, {
      name,
      image,
      isActive,
    });

    return sendSuccess(res, updated);
  } catch (error) {
    next(error);
  }
}

export async function deleteCategory(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const slug = (req.params as { slug: string }).slug;

    // Admin only
    if (!req.user || req.user.role !== "admin") {
      return sendError(res, 403, "FORBIDDEN", "Admin access required");
    }

    await categoryService.softDeleteCategory(slug);

    return sendSuccess(res, { slug });
  } catch (error) {
    next(error);
  }
}
