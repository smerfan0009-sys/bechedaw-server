import { ObjectId, type Db } from "mongodb";
import type { ReviewDoc } from "./review.model.js";

export class ReviewRepository {
  constructor(private readonly db: Db) {}

  private get reviews() {
    return this.db.collection<ReviewDoc>("reviews");
  }

  async create(review: Omit<ReviewDoc, "_id">) {
    const result = await this.reviews.insertOne({
      ...review,
      _id: new ObjectId(),
    } as ReviewDoc);

    return this.reviews.findOne({ _id: result.insertedId });
  }

  async findByOrderAndReviewer(orderId: ObjectId, reviewerId: ObjectId) {
    return this.reviews.findOne({
      orderId,
      reviewerId,
    });
  }

  async findById(id: ObjectId) {
    return this.reviews.findOne({ _id: id });
  }

  async findByReviewer(reviewerId: ObjectId) {
    return this.reviews.find({ reviewerId }).sort({ createdAt: -1 }).toArray();
  }

  async countByReviewer(reviewerId: ObjectId) {
    return this.reviews.countDocuments({ reviewerId });
  }
}
