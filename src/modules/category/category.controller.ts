import type { NextFunction, Request, Response } from "express";
import { sendSuccess, sendError } from "../../lib/api-response.js";
import * as categoryService from "./category.service.js";
import { listCategoriesQuerySchema } from "./category.validation.js";

function handleCategoryError(
  error: unknown,
  res: Response,
  next: NextFunction,
): void {
  if (error instanceof categoryService.CategoryError) {
    sendError(res, error.status, error.code, error.message);
    return;
  }

  next(error);
}

export async function createCategory(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (req.user?.role !== "admin") {
      return sendError(res, 403, "FORBIDDEN", "Admin access required");
    }

    const { slug, name, description, image, isActive } = req.body as {
      slug: string;
      name: string;
      description?: string;
      image?: string;
      isActive?: boolean;
    };

    const category = await categoryService.createCategory(slug, {
      name,
      description,
      image,
      isActive,
    });

    return sendSuccess(res, category, 201);
  } catch (error) {
    handleCategoryError(error, res, next);
  }
}

export async function listCategories(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const parsed = listCategoriesQuerySchema.safeParse({
      query: req.query,
    });

    if (!parsed.success) {
      return sendError(
        res,
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message ?? "Invalid query parameters",
      );
    }

    const categories = await categoryService.getCategories(parsed.data.query);

    return sendSuccess(res, categories);
  } catch (error) {
    handleCategoryError(error, res, next);
  }
}

function getSlugParam(req: Request): string {
  const slug = getSlugParam(req);

  return Array.isArray(slug) ? (slug[0] ?? "") : slug;
}

export async function getCategory(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const slug = getSlugParam(req);

    const category = await categoryService.getCategoryBySlug(slug);

    if (!category) {
      return sendError(res, 404, "CATEGORY_NOT_FOUND", "Category not found");
    }

    return sendSuccess(res, category);
  } catch (error) {
    handleCategoryError(error, res, next);
  }
}

export async function updateCategory(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (req.user?.role !== "admin") {
      return sendError(res, 403, "FORBIDDEN", "Admin access required");
    }

    const slug = getSlugParam(req);

    const { name, description, image, isActive } = req.body as {
      name?: string;
      description?: string;
      image?: string;
      isActive?: boolean;
    };

    const updated = await categoryService.updateCategory(slug, {
      name,
      description,
      image,
      isActive,
    });

    return sendSuccess(res, updated);
  } catch (error) {
    handleCategoryError(error, res, next);
  }
}

export async function deleteCategory(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (req.user?.role !== "admin") {
      return sendError(res, 403, "FORBIDDEN", "Admin access required");
    }

    const slug = getSlugParam(req);

    const deleted = await categoryService.softDeleteCategory(slug);

    return sendSuccess(res, deleted);
  } catch (error) {
    handleCategoryError(error, res, next);
  }
}
