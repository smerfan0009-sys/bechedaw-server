import type { ObjectId } from "mongodb";

export interface CategoryDoc {
  _id: ObjectId;
  slug: string;
  name: string;
  image: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateCategoryInput {
  name: string;
  image: string;
}

export interface UpdateCategoryInput {
  name?: string;
  image?: string;
  isActive?: boolean;
}
