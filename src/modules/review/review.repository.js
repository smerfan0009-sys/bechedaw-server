import { ObjectId } from "mongodb";
export class ReviewRepository {
    db;
    constructor(db) {
        this.db = db;
    }
    get reviews() {
        return this.db.collection("reviews");
    }
    async create(review) {
        const result = await this.reviews.insertOne({
            ...review,
            _id: new ObjectId(),
        });
        return this.reviews.findOne({ _id: result.insertedId });
    }
    async findByOrderAndReviewer(orderId, reviewerId) {
        return this.reviews.findOne({
            orderId,
            reviewerId,
        });
    }
    async findById(id) {
        return this.reviews.findOne({ _id: id });
    }
    async findByReviewer(reviewerId) {
        return this.reviews.find({ reviewerId }).sort({ createdAt: -1 }).toArray();
    }
    async countByReviewer(reviewerId) {
        return this.reviews.countDocuments({ reviewerId });
    }
}
