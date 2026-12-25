import { ObjectId, type Db, type Filter } from "mongodb";
import type {
  CreateNotificationInput,
  ListNotificationsOptions,
  NotificationDoc,
  NotificationListResult,
} from "./notification.model.js";

function parseObjectId(value: string, label: string): ObjectId | null {
  if (!ObjectId.isValid(value)) {
    return null;
  }
  return new ObjectId(value);
}

export class NotificationRepository {
  constructor(private readonly db: Db) {}

  private get notifications() {
    return this.db.collection<NotificationDoc>("notifications");
  }

  async create(input: CreateNotificationInput): Promise<{ notification: NotificationDoc; created: boolean }> {
    const now = new Date();
    const doc: Omit<NotificationDoc, "_id"> = {
      userId: input.userId,
      type: input.type,
      title: input.title.trim(),
      message: input.message.trim(),
      link: input.link ?? null,
      isRead: false,
      createdAt: now,
      ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
    };

    if (input.dedupeKey) {
      const filter = { userId: input.userId, dedupeKey: input.dedupeKey };

      try {
        const result = await this.notifications.updateOne(
          filter,
          { $setOnInsert: doc },
          { upsert: true },
        );

        const notification = await this.notifications.findOne(filter);
        if (!notification) {
          throw new Error("Notification upsert did not return a document");
        }

        return { notification, created: result.upsertedCount > 0 };
      } catch (error) {
        // Concurrent upsert race on unique (userId, dedupeKey) index.
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          (error as { code?: number }).code === 11000
        ) {
          const existing = await this.notifications.findOne(filter);
          if (existing) {
            return { notification: existing, created: false };
          }
        }
        throw error;
      }
    }

    const result = await this.notifications.insertOne(doc as NotificationDoc);
    return {
      notification: { _id: result.insertedId, ...doc },
      created: true,
    };
  }

  async findByUser(
    userId: string,
    options: ListNotificationsOptions,
  ): Promise<NotificationListResult> {
    const filter: Filter<NotificationDoc> = { userId };
    if (options.unreadOnly) {
      filter.isRead = false;
    }

    const page = Math.max(1, options.page);
    const limit = Math.min(50, Math.max(1, options.limit));
    const skip = (page - 1) * limit;

    const [notifications, total] = await Promise.all([
      this.notifications
        .find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
      this.notifications.countDocuments(filter),
    ]);

    return {
      notifications,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async countUnread(userId: string): Promise<number> {
    return this.notifications.countDocuments({ userId, isRead: false });
  }

  async findByIdForUser(id: string, userId: string) {
    const objectId = parseObjectId(id, "notification ID");
    if (!objectId) {
      return null;
    }
    return this.notifications.findOne({ _id: objectId, userId });
  }

  async markRead(id: string, userId: string) {
    const objectId = parseObjectId(id, "notification ID");
    if (!objectId) {
      return null;
    }

    return this.notifications.findOneAndUpdate(
      { _id: objectId, userId },
      { $set: { isRead: true } },
      { returnDocument: "after" },
    );
  }

  async markAllRead(userId: string): Promise<number> {
    const result = await this.notifications.updateMany(
      { userId, isRead: false },
      { $set: { isRead: true } },
    );
    return result.modifiedCount;
  }

  async deleteByUser(id: string, userId: string): Promise<boolean> {
    const objectId = parseObjectId(id, "notification ID");
    if (!objectId) {
      return false;
    }

    const result = await this.notifications.deleteOne({
      _id: objectId,
      userId,
    });
    return result.deletedCount > 0;
  }
}
