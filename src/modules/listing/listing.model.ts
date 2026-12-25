  import type { ObjectId } from "mongodb";

  export interface ListingDoc {
    _id: ObjectId;
    sellerId: ObjectId;
    categoryId: ObjectId;
    title: string;
    description: string;
    price: number;
    condition: "new" | "like-new" | "used" | "refurbished";
    images: string[];
    location: string;
    status: "pending" | "approved" | "rejected";
    isFeatured: boolean;
    isActive?: boolean;
    rejectionReason?: string | null;
    createdAt: Date;
    updatedAt: Date;
  }

  export interface CreateListingInput {
    title: string;
    description: string;
    price: number;
    condition: "new" | "like-new" | "used" | "refurbished";
    categoryId: string;
    images?: string[];
    location: string;
  }

  export interface UpdateListingInput {
    title?: string;
    description?: string;
    price?: number;
    condition?: "new" | "like-new" | "used" | "refurbished";
    categoryId?: string;
    images?: string[];
    location?: string;
    status?: "pending" | "approved" | "rejected";
    isFeatured?: boolean;
    rejectionReason?: string | null;
  }
