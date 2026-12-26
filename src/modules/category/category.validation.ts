import { z } from "zod";

const categoryImage = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || z.string().url().safeParse(value).success,
    "Image must be a valid URL",
  );

const categoryDescription = z
  .string()
  .trim()
  .max(1000, "Description must be at most 1000 characters");

const booleanQueryValue = z.preprocess((value) => {
  if (value === "true") return true;
  if (value === "false") return false;

  return value;
}, z.boolean().optional());

export const createCategorySchema = z.object({
  body: z.object({
    slug: z
      .string()
      .trim()
      .min(3, "Slug must be at least 3 characters")
      .regex(
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
        "Slug must contain only lowercase letters, numbers, and hyphens",
      ),

    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(100, "Name must be under 100 characters"),

    description: categoryDescription.optional(),
    image: categoryImage.optional(),
    isActive: z.boolean().optional(),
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

    description: categoryDescription.optional(),
    image: categoryImage.optional(),
    isActive: z.boolean().optional(),
  }),
});

export const listCategoriesQuerySchema = z.object({
  query: z.object({
    isActive: booleanQueryValue,
  }),
});
