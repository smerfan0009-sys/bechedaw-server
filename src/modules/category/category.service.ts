import { ObjectId, type Filter } from "mongodb";
import { connectDB } from "../../config/db.js";
import type {
  CategoryDoc,
  CreateCategoryInput,
  UpdateCategoryInput,
} from "./category.model.js";

export class CategoryError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
    this.name = "CategoryError";
  }
}

function getCategoryFilter(slug: string): Filter<CategoryDoc> {
  return { slug };
}

export async function createCategory(slug: string, input: CreateCategoryInput) {
  const db = await connectDB();
  const categories = db.collection<CategoryDoc>("categories");

  const normalizedSlug = slug.trim().toLowerCase();

  const existing = await categories.findOne(getCategoryFilter(normalizedSlug));

  if (existing) {
    throw new CategoryError(
      409,
      "CATEGORY_EXISTS",
      "A category with this slug already exists.",
    );
  }

  const now = new Date();

  const category: CategoryDoc = {
    _id: new ObjectId(),
    slug: normalizedSlug,
    name: input.name.trim(),
    description: input.description?.trim() ?? "",
    image: input.image?.trim() ?? "",
    isActive: input.isActive ?? true,
    createdAt: now,
    updatedAt: now,
  };

  await categories.insertOne(category);

  return category;
}

export async function getCategories(filters: { isActive?: boolean } = {}) {
  const db = await connectDB();
  const categories = db.collection<CategoryDoc>("categories");

  const query: Filter<CategoryDoc> = {};

  if (typeof filters.isActive === "boolean") {
    query.isActive = filters.isActive;
  }

  return categories.find(query).sort({ name: 1 }).toArray();
}

export async function getCategoryBySlug(slug: string) {
  const db = await connectDB();
  const categories = db.collection<CategoryDoc>("categories");

  return categories.findOne(getCategoryFilter(slug.trim().toLowerCase()));
}

export async function updateCategory(slug: string, input: UpdateCategoryInput) {
  const db = await connectDB();
  const categories = db.collection<CategoryDoc>("categories");

  const updateData: Partial<
    Pick<CategoryDoc, "name" | "description" | "image" | "isActive">
  > & { updatedAt: Date } = {
    updatedAt: new Date(),
  };

  if (input.name !== undefined) {
    updateData.name = input.name.trim();
  }

  if (input.description !== undefined) {
    updateData.description = input.description.trim();
  }

  if (input.image !== undefined) {
    updateData.image = input.image.trim();
  }

  if (input.isActive !== undefined) {
    updateData.isActive = input.isActive;
  }

  const updated = await categories.findOneAndUpdate(
    getCategoryFilter(slug.trim().toLowerCase()),
    {
      $set: updateData,
    },
    {
      returnDocument: "after",
    },
  );

  if (!updated) {
    throw new CategoryError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }

  return updated;
}

export async function softDeleteCategory(slug: string) {
  const db = await connectDB();
  const categories = db.collection<CategoryDoc>("categories");

  const normalizedSlug = slug.trim().toLowerCase();

  const category = await categories.findOne(getCategoryFilter(normalizedSlug));

  if (!category) {
    throw new CategoryError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }

  const listingsCollection = db.collection<{
    categoryId: ObjectId;
    isActive: boolean;
  }>("listings");

  const dependentCount = await listingsCollection.countDocuments({
    categoryId: category._id,
    isActive: true,
  });

  if (dependentCount > 0) {
    throw new CategoryError(
      409,
      "CATEGORY_IN_USE",
      `Cannot delete category: ${dependentCount} active listing(s) depend on it.`,
    );
  }

  const updated = await categories.findOneAndUpdate(
    getCategoryFilter(normalizedSlug),
    {
      $set: {
        isActive: false,
        updatedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
    },
  );

  if (!updated) {
    throw new CategoryError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }

  return updated;
}
