import { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";
export class ServiceError extends Error {
    statusCode;
    code;
    constructor(statusCode, code, message) {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.name = "ServiceError";
    }
}
function parseObjectId(id, label = "ID") {
    if (!ObjectId.isValid(id)) {
        throw new ServiceError(400, "INVALID_ID", `Invalid ${label}`);
    }
    return new ObjectId(id);
}
function userIdFilter(userId) {
    return ObjectId.isValid(userId)
        ? { $or: [{ _id: new ObjectId(userId) }, { id: userId }] }
        : { $or: [{ id: userId }, { _id: userId }] };
}
async function createNotificationSafe(db, payload) {
    try {
        await db.collection("notifications").insertOne({
            ...payload,
            isRead: false,
            createdAt: new Date(),
        });
    }
    catch {
        // Non-blocking: do not fail the approval/rejection transaction
    }
}
export class SellerApplicationService {
    async createApplication(actor, input) {
        const db = await connectDB();
        const apps = db.collection("sellerApplications");
        const users = db.collection("users");
        const userDoc = await users.findOne(userIdFilter(actor.id), {
            projection: { role: 1, sellerStatus: 1 },
        });
        if (!userDoc) {
            throw new ServiceError(404, "USER_NOT_FOUND", "User account not found");
        }
        if (userDoc.role === "seller" && userDoc.sellerStatus === "approved") {
            throw new ServiceError(409, "ALREADY_APPROVED_SELLER", "Your account is already an approved seller");
        }
        const existingPending = await apps.findOne({
            userId: actor.id,
            status: "pending",
        });
        if (existingPending) {
            throw new ServiceError(409, "APPLICATION_EXISTS", "You already have a pending seller application");
        }
        const now = new Date();
        const doc = {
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
        const result = await apps.insertOne(doc);
        // Keep user's sellerStatus in sync if they already have seller role
        if (userDoc.role === "seller") {
            await users.updateOne(userIdFilter(actor.id), {
                $set: { sellerStatus: "pending", updatedAt: now },
            });
        }
        return { _id: result.insertedId, ...doc };
    }
    async getMyApplication(userId) {
        const db = await connectDB();
        return db
            .collection("sellerApplications")
            .find({ userId })
            .sort({ createdAt: -1 })
            .toArray();
    }
    async listApplications(status) {
        const db = await connectDB();
        const filter = status ? { status } : {};
        return db
            .collection("sellerApplications")
            .aggregate([
            { $match: filter },
            { $sort: { createdAt: -1 } },
            {
                $addFields: {
                    userObjectId: {
                        $cond: [
                            {
                                $regexMatch: { input: "$userId", regex: /^[0-9a-fA-F]{24}$/ },
                            },
                            { $toObjectId: "$userId" },
                            null,
                        ],
                    },
                },
            },
            {
                $lookup: {
                    from: "users",
                    let: { uidStr: "$userId", uidObj: "$userObjectId" },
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
            { $unwind: { path: "$applicant", preserveNullAndEmptyArrays: true } },
            { $project: { userObjectId: 0 } },
        ])
            .toArray();
    }
    async approveApplication(applicationId, admin) {
        const appObjectId = parseObjectId(applicationId, "application ID");
        const db = await connectDB();
        const client = db.client;
        const now = new Date();
        const executeDecision = async (session) => {
            const apps = db.collection("sellerApplications");
            const users = db.collection("users");
            const application = await apps.findOne({ _id: appObjectId }, { session });
            if (!application) {
                throw new ServiceError(404, "APPLICATION_NOT_FOUND", "Seller application not found");
            }
            if (application.status !== "pending") {
                throw new ServiceError(409, "INVALID_STATUS_TRANSITION", `Cannot approve an application that is already ${application.status}`);
            }
            const updatedApp = await apps.findOneAndUpdate({ _id: appObjectId, status: "pending" }, {
                $set: {
                    status: "approved",
                    rejectionReason: null,
                    reviewedBy: admin.id,
                    reviewedAt: now,
                    updatedAt: now,
                },
            }, { returnDocument: "after", session });
            if (!updatedApp) {
                throw new ServiceError(409, "CONCURRENT_UPDATE", "Application was already processed by another admin");
            }
            // Preserve admin role if somehow an admin submitted a test application
            const targetUser = await users.findOne(userIdFilter(application.userId), {
                projection: { role: 1 },
                session,
            });
            if (!targetUser) {
                throw new ServiceError(404, "USER_NOT_FOUND", "Applicant user account not found");
            }
            await users.updateOne(userIdFilter(application.userId), {
                $set: {
                    role: targetUser.role === "admin" ? "admin" : "seller",
                    sellerStatus: "approved",
                    businessName: application.businessName,
                    businessDescription: application.businessDescription,
                    updatedAt: now,
                },
            }, { session });
            return updatedApp;
        };
        let updatedApplication;
        const session = client.startSession();
        try {
            await session.withTransaction(async () => {
                updatedApplication = await executeDecision(session);
            });
        }
        catch (err) {
            // Fallback for standalone MongoDB instances without replica-set transactions
            const msg = err instanceof Error ? err.message : "";
            if (msg.includes("Transaction numbers are only allowed") ||
                msg.includes("replica set")) {
                updatedApplication = await executeDecision();
            }
            else {
                throw err;
            }
        }
        finally {
            await session.endSession();
        }
        await createNotificationSafe(db, {
            userId: updatedApplication.userId,
            title: "Seller Application Approved",
            message: `Your shop "${updatedApplication.businessName}" is approved. You can now create listings.`,
            type: "seller_application",
        });
        return updatedApplication;
    }
    async rejectApplication(applicationId, admin, reason) {
        const appObjectId = parseObjectId(applicationId, "application ID");
        const db = await connectDB();
        const apps = db.collection("sellerApplications");
        const users = db.collection("users");
        const now = new Date();
        const application = await apps.findOne({ _id: appObjectId });
        if (!application) {
            throw new ServiceError(404, "APPLICATION_NOT_FOUND", "Seller application not found");
        }
        if (application.status !== "pending") {
            throw new ServiceError(409, "INVALID_STATUS_TRANSITION", `Cannot reject an application that is already ${application.status}`);
        }
        const updatedApp = await apps.findOneAndUpdate({ _id: appObjectId, status: "pending" }, {
            $set: {
                status: "rejected",
                rejectionReason: reason?.trim() ||
                    "Application did not meet verification requirements",
                reviewedBy: admin.id,
                reviewedAt: now,
                updatedAt: now,
            },
        }, { returnDocument: "after" });
        if (!updatedApp) {
            throw new ServiceError(409, "CONCURRENT_UPDATE", "Application was already processed by another admin");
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
        await createNotificationSafe(db, {
            userId: updatedApp.userId,
            title: "Seller Application Rejected",
            message: updatedApp.rejectionReason || "Your seller application was rejected.",
            type: "seller_application",
        });
        return updatedApp;
    }
}
export const sellerApplicationService = new SellerApplicationService();
