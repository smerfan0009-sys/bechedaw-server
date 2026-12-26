import type { NextFunction, Request, Response } from "express";
import { sendSuccess, sendError } from "../../lib/api-response.js";
import * as categoryService from "./category.service.js";
import { listCategoriesQuerySchema } from "./category.validation.js";

function handleCategoryError(
  error: unknown,
  res: Response,
  next: NextFunction,
  operation: string,
): void {
  if (error instanceof categoryService.CategoryError) {
    sendError(res, error.status, error.code, error.message);
    return;
  }

  // This will make the actual error visible in Vercel Runtime Logs.
  console.error(`[Category Controller - ${operation}]`, error);

  next(error);
}

function getSlugParam(req: Request): string {
  const slug = req.params.slug;

  return typeof slug === "string" ? slug.trim() : "";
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
    handleCategoryError(error, res, next, "createCategory");
  }
}

export async function listCategories(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const parsed = listCategoriesQuerySchema.safeParse({
      query: {
        isActive: req.query.isActive,
      },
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
    handleCategoryError(error, res, next, "listCategories");
  }
}

export async function getCategory(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    const slug = getSlugParam(req);

    if (!slug) {
      return sendError(res, 400, "INVALID_SLUG", "Category slug is required");
    }

    const category = await categoryService.getCategoryBySlug(slug);

    if (!category) {
      return sendError(res, 404, "CATEGORY_NOT_FOUND", "Category not found");
    }

    return sendSuccess(res, category);
  } catch (error) {
    handleCategoryError(error, res, next, "getCategory");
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

    if (!slug) {
      return sendError(res, 400, "INVALID_SLUG", "Category slug is required");
    }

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
    handleCategoryError(error, res, next, "updateCategory");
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

    if (!slug) {
      return sendError(res, 400, "INVALID_SLUG", "Category slug is required");
    }

    const deleted = await categoryService.softDeleteCategory(slug);

    return sendSuccess(res, deleted);
  } catch (error) {
    handleCategoryError(error, res, next, "deleteCategory");
  }
}
