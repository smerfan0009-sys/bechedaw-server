import { z } from "zod";

export const createCategorySchema = z.object({
  body: z.object({
    slug: z
      .string()
      .trim()
      .min(3, "Slug must be at least 3 characters")
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must contain only lowercase letters, numbers, and hyphens"),
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(100, "Name must be under 100 characters"),
    image: z
      .string()
      .trim()
      .min(1, "Image URL is required")
      .url("Image must be a valid URL"),
  }),
});

export const updateCategorySchema = z.object({
  body: z.object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(100, "Name must be under 100 characters")
      .optional(),
    image: z
      .string()
      .trim()
      .min(1, "Image URL")
      .url("Image must be a valid URL")
      .optional(),
    isActive: z.boolean().optional(),
  }),
});

export const listCategoriesQuerySchema = z.object({
  query: z.object({
    isActive: z.boolean().optional(),
  }),
});
