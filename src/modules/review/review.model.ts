import type { ObjectId } from "mongodb";

export interface ReviewDoc {
  _id: ObjectId;
  orderId: ObjectId;
  reviewerId: ObjectId;
  sellerId: ObjectId;
  listingId: ObjectId;
  rating: number;
  comment: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateReviewInput {
  orderId: string;
  rating: number;
  comment: string;
}
