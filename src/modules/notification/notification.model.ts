import type { ObjectId } from "mongodb";

export const NOTIFICATION_TYPES = [
  "listing_approved",
  "listing_rejected",
  "seller_application_submitted",
  "seller_approved",
  "seller_rejected",
  "order_placed",
  "order_confirmed",
  "order_shipped",
  "order_delivered",
  "order_cancelled",
  "payment_success",
  "refund_initiated",
  "review_received",
  "seller_application",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationDoc {
  _id: ObjectId;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link: string | null;
  isRead: boolean;
  createdAt: Date;
  dedupeKey?: string;
}

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  link?: string | null;
  dedupeKey?: string;
}

export interface ListNotificationsOptions {
  unreadOnly?: boolean;
  page: number;
  limit: number;
}

export interface NotificationListResult {
  notifications: NotificationDoc[];
  total: number;
  page: number;
  limit: number;
  pages: number;
}
