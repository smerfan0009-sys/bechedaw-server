import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";
import type { CategoryDoc, CreateCategoryInput, UpdateCategoryInput } from "./category.model.js";

export class CategoryError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

function getCategoryFilter(slug: string) {
  return { slug };
}

export async function createCategory(slug: string, input: CreateCategoryInput) {
  const db = await connectDB();
  const categories = db.collection<CategoryDoc>("categories");

  // Check if category with same slug already exists
  const existing = await categories.findOne(getCategoryFilter(slug));
  if (existing) {
    throw new CategoryError(409, "CATEGORY_EXISTS", "A category with this slug already exists.");
  }

  const now = new Date();
  const doc: Omit<CategoryDoc, "_id"> = {
    slug,
    name: input.name.trim(),
    description: input.description?.trim() ?? "",
    image: input.image?.trim() ?? "",
    isActive: input.isActive ?? true,
    createdAt: now,
    updatedAt: now,
  };

  const result = await categories.insertOne(doc as CategoryDoc);
  return { _id: result.insertedId, ...doc };
}

export async function getCategories(filters: { isActive?: boolean } = {}) {
  const db = await connectDB();
  const categories = db.collection<CategoryDoc>("categories");

  const filter: any = {};
  if (filters.isActive !== undefined) {
    filter.isActive = filters.isActive;
  }

  return categories.find(filter).sort({ name: 1 }).toArray();
}

export async function getCategoryBySlug(slug: string) {
  const db = await connectDB();
  const categories = db.collection<CategoryDoc>("categories");
  return categories.findOne(getCategoryFilter(slug));
}

export async function updateCategory(slug: string, input: UpdateCategoryInput) {
  const db = await connectDB();
  const categories = db.collection<CategoryDoc>("categories");

  const updateData: any = {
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

  const result = await categories.findOneAndUpdate(
    getCategoryFilter(slug),
    { $set: updateData },
    { returnDocument: "after" },
  );

  if (!result) {
    throw new CategoryError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }
  return result;
}

export async function softDeleteCategory(slug: string) {
  const db = await connectDB();
  const categories = db.collection<CategoryDoc>("categories");
  const category = await categories.findOne(getCategoryFilter(slug));
  if (!category) {
    throw new CategoryError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }

  // Check for dependent listings
  const listingsCollection = db.collection<{
    categoryId: ObjectId;
  }>("listings");
  const dependentCount = await listingsCollection.countDocuments({
    categoryId: category._id,
    isActive: true,
  });

  if (dependentCount > 0) {
    throw new CategoryError(409, "CATEGORY_IN_USE", `Cannot delete category: ${dependentCount} active listing(s) depend on it.`);
  }

  const result = await categories.findOneAndUpdate(
    getCategoryFilter(slug),
    { $set: { isActive: false, updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  if (!result) {
    throw new CategoryError(404, "CATEGORY_NOT_FOUND", "Category not found");
  }
  return result;
}
