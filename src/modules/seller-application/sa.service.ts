import { ObjectId, type ClientSession } from "mongodb";
import { connectDB } from "../../config/db.js";
import { ServiceError } from "../../lib/http-error.js";
import type { AuthContextUser } from "../../types/express.js";
import { notificationService } from "../notification/notification.service.js";

export { ServiceError };

export type ApplicationStatus = "pending" | "approved" | "rejected";

export interface SellerApplicationDoc {
  _id: ObjectId;
  userId: string;
  businessName: string;
  businessDescription: string;
  nidOrDocument: string;
  status: ApplicationStatus;
  rejectionReason?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateSellerApplicationInput {
  businessName: string;
  businessDescription: string;
  nidOrDocument: string;
}

function parseObjectId(id: string, label = "ID"): ObjectId {
  if (!ObjectId.isValid(id)) {
    throw new ServiceError(400, "INVALID_ID", `Invalid ${label}`);
  }
  return new ObjectId(id);
}

function userIdFilter(userId: string) {
  if (!ObjectId.isValid(userId)) {
    throw new ServiceError(400, "INVALID_USER_ID", "Invalid user ID");
  }

  return {
    _id: new ObjectId(userId),
  };
}

export class SellerApplicationService {
  async createApplication(
    actor: AuthContextUser,
    input: CreateSellerApplicationInput,
  ) {
    const db = await connectDB();
    const apps = db.collection<SellerApplicationDoc>("sellerApplications");
    const users = db.collection("user");

    const userDoc = await users.findOne(userIdFilter(actor.id), {
      projection: { role: 1, sellerStatus: 1 },
    });

    if (!userDoc) {
      throw new ServiceError(404, "USER_NOT_FOUND", "User account not found");
    }

    if (userDoc.role === "seller" && userDoc.sellerStatus === "approved") {
      throw new ServiceError(
        409,
        "ALREADY_APPROVED_SELLER",
        "Your account is already an approved seller",
      );
    }

    const existingPending = await apps.findOne({
      userId: actor.id,
      status: "pending",
    });

    if (existingPending) {
      throw new ServiceError(
        409,
        "APPLICATION_EXISTS",
        "You already have a pending seller application",
      );
    }

    const now = new Date();
    const doc: Omit<SellerApplicationDoc, "_id"> = {
      userId: actor.id,
      businessName: input.businessName.trim(),
      businessDescription: input.businessDescription.trim(),
      nidOrDocument: input.nidOrDocument.trim(),
      status: "pending",
      rejectionReason: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    const result = await apps.insertOne(doc as SellerApplicationDoc);

    // Keep user's sellerStatus in sync if they already have seller role
    await users.updateOne(userIdFilter(actor.id), {
      $set: {
        sellerStatus: "pending",
        updatedAt: now,
      },
    });

    await notificationService.notifySellerApplicationSubmitted(
      actor.id,
      {
        _id: result.insertedId,
        businessName: doc.businessName,
        status: "pending",
      },
      actor.name,
    );

    return { _id: result.insertedId, ...doc };
  }

  async getMyApplication(userId: string) {
    const db = await connectDB();
    return db
      .collection<SellerApplicationDoc>("sellerApplications")
      .find({ userId })
      .sort({ createdAt: -1 })
      .toArray();
  }


async listApplications(status?: ApplicationStatus) {
  const db = await connectDB();
  const filter = status ? { status } : {};

  return db
    .collection<SellerApplicationDoc>("sellerApplications")
    .aggregate([
      { $match: filter },
      { $sort: { createdAt: -1 } },
      {
        $addFields: {
          userObjectId: {
            $cond: [
              {
                $regexMatch: {
                  input: "$userId",
                  regex: /^[0-9a-fA-F]{24}$/,
                },
              },
              { $toObjectId: "$userId" },
              null,
            ],
          },
        },
      },
      {
        $lookup: {
          from: "user",
          let: {
            uidStr: "$userId",
            uidObj: "$userObjectId",
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $or: [
                    { $eq: ["$id", "$$uidStr"] },
                    { $eq: [{ $toString: "$_id" }, "$$uidStr"] },
                    { $eq: ["$_id", "$$uidObj"] },
                  ],
                },
              },
            },
            {
              $project: {
                name: 1,
                email: 1,
                role: 1,
                sellerStatus: 1,
                isBanned: 1,
              },
            },
          ],
          as: "applicant",
        },
      },
      {
        $unwind: {
          path: "$applicant",
          preserveNullAndEmptyArrays: true,
        },
      },

      // Resolve reviewer/admin name
      {
        $lookup: {
          from: "user",
          let: {
            reviewerId: { $ifNull: ["$reviewedBy", ""] },
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $or: [
                    { $eq: ["$id", "$$reviewerId"] },
                    {
                      $eq: [
                        { $toString: "$_id" },
                        "$$reviewerId",
                      ],
                    },
                  ],
                },
              },
            },
            {
              $project: {
                _id: 0,
                name: 1,
              },
            },
            { $limit: 1 },
          ],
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
        $project: {
          userObjectId: 0,
        },
      },
    ])
    .toArray();
}

  async approveApplication(applicationId: string, admin: AuthContextUser) {
    const appObjectId = parseObjectId(applicationId, "application ID");
    const db = await connectDB();
    const client = db.client;
    const now = new Date();

    const executeDecision = async (session?: ClientSession) => {
      const apps = db.collection<SellerApplicationDoc>("sellerApplications");
      const users = db.collection("user");

      const application = await apps.findOne({ _id: appObjectId }, { session });

      if (!application) {
        throw new ServiceError(
          404,
          "APPLICATION_NOT_FOUND",
          "Seller application not found",
        );
      }

      if (application.status !== "pending") {
        throw new ServiceError(
          409,
          "INVALID_STATUS_TRANSITION",
          `Cannot approve an application that is already ${application.status}`,
        );
      }

      const updatedApp = await apps.findOneAndUpdate(
        { _id: appObjectId, status: "pending" },
        {
          $set: {
            status: "approved",
            rejectionReason: null,
            reviewedBy: admin.id,
            reviewedAt: now,
            updatedAt: now,
          },
        },
        { returnDocument: "after", session },
      );

      if (!updatedApp) {
        throw new ServiceError(
          409,
          "CONCURRENT_UPDATE",
          "Application was already processed by another admin",
        );
      }

      // Preserve admin role if somehow an admin submitted a test application
      const targetUser = await users.findOne(userIdFilter(application.userId), {
        projection: { role: 1 },
        session,
      });

      if (!targetUser) {
        throw new ServiceError(
          404,
          "USER_NOT_FOUND",
          "Applicant user account not found",
        );
      }

      await users.updateOne(
        userIdFilter(application.userId),
        {
          $set: {
            role: targetUser.role === "admin" ? "admin" : "seller",
            sellerStatus: "approved",
            businessName: application.businessName,
            businessDescription: application.businessDescription,
            updatedAt: now,
          },
        },
        { session },
      );

      return updatedApp;
    };

    let updatedApplication: SellerApplicationDoc;
    const session = client.startSession();
    try {
      await session.withTransaction(async () => {
        updatedApplication = await executeDecision(session);
      });
    } catch (err) {
      // Fallback for standalone MongoDB instances without replica-set transactions
      const msg = err instanceof Error ? err.message : "";
      if (
        msg.includes("Transaction numbers are only allowed") ||
        msg.includes("replica set")
      ) {
        updatedApplication = await executeDecision();
      } else {
        throw err;
      }
    } finally {
      await session.endSession();
    }

    await notificationService.notifySellerApplicationDecision(
      updatedApplication!.userId,
      updatedApplication!,
      "approved",
    );

    return updatedApplication!;
  }

  async rejectApplication(
    applicationId: string,
    admin: AuthContextUser,
    reason?: string,
  ) {
    const appObjectId = parseObjectId(applicationId, "application ID");
    const db = await connectDB();
    const apps = db.collection<SellerApplicationDoc>("sellerApplications");
    const users = db.collection("user");
    const now = new Date();

    const application = await apps.findOne({ _id: appObjectId });
    if (!application) {
      throw new ServiceError(
        404,
        "APPLICATION_NOT_FOUND",
        "Seller application not found",
      );
    }

    if (application.status !== "pending") {
      throw new ServiceError(
        409,
        "INVALID_STATUS_TRANSITION",
        `Cannot reject an application that is already ${application.status}`,
      );
    }

    const updatedApp = await apps.findOneAndUpdate(
      { _id: appObjectId, status: "pending" },
      {
        $set: {
          status: "rejected",
          rejectionReason:
            reason?.trim() ||
            "Application did not meet verification requirements",
          reviewedBy: admin.id,
          reviewedAt: now,
          updatedAt: now,
        },
      },
      { returnDocument: "after" },
    );

    if (!updatedApp) {
      throw new ServiceError(
        409,
        "CONCURRENT_UPDATE",
        "Application was already processed by another admin",
      );
    }

    const targetUser = await users.findOne(userIdFilter(application.userId), {
      projection: { role: 1 },
    });

    if (targetUser) {
      const nextRole = targetUser.role === "admin" ? "admin" : "user";
      await users.updateOne(userIdFilter(application.userId), {
        $set: {
          role: nextRole,
          sellerStatus: "rejected",
          updatedAt: now,
        },
      });
    }

    await notificationService.notifySellerApplicationDecision(
      updatedApp.userId,
      updatedApp,
      "rejected",
    );

    return updatedApp;
  }
}

export const sellerApplicationService = new SellerApplicationService();
