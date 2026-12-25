import { ObjectId, type Db, type Document } from "mongodb";

import type { ReviewDoc } from "./review.model.js";

export interface AdminReviewRecord extends ReviewDoc {
  reviewerName?: string;
  listingTitle?: string;
}

export interface PublicReviewRecord extends ReviewDoc {
  reviewerName?: string;
  reviewerImage?: string | null;
  listingTitle?: string;
}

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

  // Public: Homepage testimonials
  async findAllPublic(options: { page: number; limit: number }) {
    const { page, limit } = options;

    const pipeline: Document[] = [
      // Only valid reviews with non-empty comments.
      {
        $match: {
          rating: {
            $gte: 1,
            $lte: 5,
          },
          comment: {
            $type: "string",
            $regex: /\S/,
          },
        },
      },

      // Get reviewer information from Better Auth user collection.
      {
        $lookup: {
          from: "user",
          localField: "reviewerId",
          foreignField: "_id",
          as: "reviewer",
        },
      },
      {
        $unwind: {
          path: "$reviewer",
          preserveNullAndEmptyArrays: true,
        },
      },

      // Get listing information.
      {
        $lookup: {
          from: "listings",
          localField: "listingId",
          foreignField: "_id",
          as: "listing",
        },
      },
      {
        $unwind: {
          path: "$listing",
          preserveNullAndEmptyArrays: true,
        },
      },

      // Prepare public review fields.
      {
        $addFields: {
          reviewerName: {
            $ifNull: [
              "$reviewer.name",
              {
                $ifNull: [
                  "$reviewer.fullName",
                  {
                    $trim: {
                      input: {
                        $concat: [
                          {
                            $ifNull: ["$reviewer.firstName", ""],
                          },
                          " ",
                          {
                            $ifNull: ["$reviewer.lastName", ""],
                          },
                        ],
                      },
                    },
                  },
                ],
              },
            ],
          },

          reviewerImage: {
            $ifNull: ["$reviewer.image", null],
          },

          listingTitle: {
            $ifNull: [
              "$listing.title",
              {
                $ifNull: [
                  "$listing.productName",
                  {
                    $ifNull: ["$listing.name", ""],
                  },
                ],
              },
            ],
          },
        },
      },

      // Paginate and count in one aggregation.
      {
        $facet: {
          reviews: [
            {
              $sort: {
                createdAt: -1,
                _id: -1,
              },
            },
            {
              $skip: (page - 1) * limit,
            },
            {
              $limit: limit,
            },
            {
              $project: {
                reviewer: 0,
                listing: 0,

                // Do not expose internal references publicly.
                reviewerId: 0,
                sellerId: 0,
                orderId: 0,
                listingId: 0,
                updatedAt: 0,
              },
            },
          ],

          total: [
            {
              $count: "count",
            },
          ],
        },
      },
    ];

    const [result] = await this.reviews
      .aggregate<{
        reviews: PublicReviewRecord[];
        total: { count: number }[];
      }>(pipeline)
      .toArray();

    return {
      reviews: result?.reviews ?? [],
      total: result?.total[0]?.count ?? 0,
    };
  }

  // Admin: All review pagination and search.
  async findAllForAdmin(options: {
    page: number;
    limit: number;
    search?: string;
  }) {
    const { page, limit, search = "" } = options;

    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    const searchRegex = new RegExp(escapedSearch, "i");

    const searchStages = search.trim()
      ? [
          {
            $match: {
              $or: [
                { comment: searchRegex },
                { reviewerName: searchRegex },
                { listingTitle: searchRegex },
              ],
            },
          },
        ]
      : [];

    const pipeline = [
      {
        $lookup: {
          from: "user",
          localField: "reviewerId",
          foreignField: "_id",
          as: "reviewer",
        },
      },
      {
        $unwind: {
          path: "$reviewer",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: "listings",
          localField: "listingId",
          foreignField: "_id",
          as: "listing",
        },
      },
      {
        $unwind: {
          path: "$listing",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $addFields: {
          reviewerName: {
            $ifNull: [
              "$reviewer.name",
              {
                $ifNull: [
                  "$reviewer.fullName",
                  {
                    $trim: {
                      input: {
                        $concat: [
                          {
                            $ifNull: ["$reviewer.firstName", ""],
                          },
                          " ",
                          {
                            $ifNull: ["$reviewer.lastName", ""],
                          },
                        ],
                      },
                    },
                  },
                ],
              },
            ],
          },

          listingTitle: {
            $ifNull: [
              "$listing.title",
              {
                $ifNull: [
                  "$listing.productName",
                  {
                    $ifNull: ["$listing.name", ""],
                  },
                ],
              },
            ],
          },
        },
      },
      {
        $facet: {
          reviews: [
            ...searchStages,
            {
              $sort: {
                createdAt: -1,
                _id: -1,
              },
            },
            {
              $skip: (page - 1) * limit,
            },
            {
              $limit: limit,
            },
            {
              $project: {
                reviewer: 0,
                listing: 0,
              },
            },
          ],

          total: [
            ...searchStages,
            {
              $count: "count",
            },
          ],
        },
      },
    ];

    const [result] = await this.reviews
      .aggregate<{
        reviews: AdminReviewRecord[];
        total: { count: number }[];
      }>(pipeline)
      .toArray();

    return {
      reviews: result?.reviews ?? [],
      total: result?.total[0]?.count ?? 0,
    };
  }

  // Admin: Delete review.
  async deleteById(id: ObjectId) {
    const result = await this.reviews.deleteOne({ _id: id });

    return result.deletedCount === 1;
  }
}
