import type { ObjectId } from "mongodb";
import { connectDB } from "../../config/db.js";
import { ServiceError } from "../../lib/http-error.js";
import type {
  CreateNotificationInput,
  ListNotificationsOptions,
  NotificationDoc,
  NotificationListResult,
} from "./notification.model.js";
import { NotificationRepository } from "./notification.repository.js";

interface BusinessEventActor {
  _id?: ObjectId | string;
  userId?: string;
  businessName?: string;
  status?: string;
  rejectionReason?: string | null;
}

interface ListingEventDoc {
  _id: ObjectId | string;
  sellerId: ObjectId | string;
  title: string;
  status: string;
}

interface OrderEventDoc {
  _id: ObjectId | string;
  buyerId: ObjectId | string;
  sellerId: ObjectId | string;
  amount?: number;
  status?: string;
  paymentStatus?: string;
}

interface ReviewEventDoc {
  _id?: ObjectId | string;
  orderId: ObjectId | string;
  reviewerId: ObjectId | string;
  sellerId: ObjectId | string;
  rating: number;
}

function idToString(value: ObjectId | string | undefined): string {
  return value === undefined ? "" : String(value);
}

export class NotificationService {
  private async repo(): Promise<NotificationRepository> {
    const db = await connectDB();
    return new NotificationRepository(db);
  }

  async createNotification(input: CreateNotificationInput): Promise<NotificationDoc> {
    if (!input.userId || !input.title?.trim() || !input.message?.trim()) {
      throw new ServiceError(
        400,
        "INVALID_NOTIFICATION",
        "Notification userId, title, and message are required",
      );
    }
    const repository = await this.repo();
    const result = await repository.create(input);
    return result.notification;
  }

  private async createNotificationSafe(
    input: CreateNotificationInput,
  ): Promise<NotificationDoc | null> {
    try {
      return await this.createNotification(input);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error(`[notifications] failed to create notification: ${message}`);
      return null;
    }
  }

  async listNotifications(
    userId: string,
    options: ListNotificationsOptions,
  ): Promise<NotificationListResult & { unreadCount: number }> {
    const repository = await this.repo();
    const [result, unreadCount] = await Promise.all([
      repository.findByUser(userId, options),
      repository.countUnread(userId),
    ]);
    return { ...result, unreadCount };
  }

  async getUnreadCount(userId: string): Promise<number> {
    const repository = await this.repo();
    return repository.countUnread(userId);
  }

  async markAsRead(userId: string, notificationId: string): Promise<NotificationDoc> {
    const repository = await this.repo();
    const notification = await repository.markRead(notificationId, userId);
    if (!notification) {
      throw new ServiceError(
        404,
        "NOTIFICATION_NOT_FOUND",
        "Notification not found",
      );
    }
    return notification;
  }

  async markAllAsRead(userId: string): Promise<number> {
    const repository = await this.repo();
    return repository.markAllRead(userId);
  }

  async deleteNotification(userId: string, notificationId: string): Promise<boolean> {
    const repository = await this.repo();
    return repository.deleteByUser(notificationId, userId);
  }

  async notifySellerApplicationSubmitted(
    userId: string,
    application: BusinessEventActor,
    applicantName?: string,
  ): Promise<void> {
    const appId = idToString(application._id);
    const businessName = application.businessName ?? "your business";

    await this.createNotificationSafe({
      userId,
      type: "seller_application_submitted",
      title: "Seller Application Submitted",
      message: `Your seller application for "${businessName}" has been submitted and is pending review.`,
      link: "/dashboard/user/become-seller",
      dedupeKey: `seller_application_submitted:${appId}:${userId}`,
    });

    // Notify admins about the new application (best-effort).
    try {
      const db = await connectDB();
      const admins = await db
        .collection("user")
        .find({ role: "admin" }, { projection: { _id: 1, id: 1 } })
        .toArray();

      await Promise.all(
        admins.map((admin) => {
          const adminId = idToString(admin._id ?? admin.id);
          if (!adminId) return Promise.resolve();
          return this.createNotificationSafe({
            userId: adminId,
            type: "seller_application_submitted",
            title: "New Seller Application",
            message: `${applicantName ?? "A user"} submitted a seller application for "${businessName}".`,
            link: "/dashboard/admin/sellers",
            dedupeKey: `seller_application_submitted:admin:${appId}:${adminId}`,
          });
        }),
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      console.error(`[notifications] failed to notify admins: ${message}`);
    }
  }

  async notifySellerApplicationDecision(
    userId: string,
    application: BusinessEventActor,
    decision: "approved" | "rejected",
  ): Promise<void> {
    const appId = idToString(application._id);
    const businessName = application.businessName ?? "Your shop";

    if (decision === "approved") {
      await this.createNotificationSafe({
        userId,
        type: "seller_approved",
        title: "Seller Application Approved",
        message: `Your shop "${businessName}" is approved. You can now create listings.`,
        link: "/dashboard/seller",
        dedupeKey: `seller_approved:${appId}:${userId}`,
      });
      return;
    }

    const reason =
      application.rejectionReason || "Your seller application was rejected.";
    await this.createNotificationSafe({
      userId,
      type: "seller_rejected",
      title: "Seller Application Rejected",
      message: reason,
      link: "/dashboard/user/become-seller",
      dedupeKey: `seller_rejected:${appId}:${userId}`,
    });
  }

  async notifyListingModerated(
    listing: ListingEventDoc,
    status: "approved" | "rejected",
    reason?: string | null,
  ): Promise<void> {
    const listingId = idToString(listing._id);
    const sellerId = idToString(listing.sellerId);
    if (!sellerId) return;

    if (status === "approved") {
      await this.createNotificationSafe({
        userId: sellerId,
        type: "listing_approved",
        title: "Listing Approved",
        message: `Your listing "${listing.title}" has been approved and is now visible to buyers.`,
        link: `/dashboard/seller/listings`,
        dedupeKey: `listing_approved:${listingId}:${sellerId}`,
      });
      return;
    }

    const suffix = reason?.trim() ? ` Reason: ${reason.trim()}` : "";
    await this.createNotificationSafe({
      userId: sellerId,
      type: "listing_rejected",
      title: "Listing Rejected",
      message: `Your listing "${listing.title}" was rejected.${suffix}`,
      link: `/dashboard/seller/listings`,
      dedupeKey: `listing_rejected:${listingId}:${sellerId}`,
    });
  }

  async notifyOrderPlaced(order: OrderEventDoc): Promise<void> {
    const orderId = idToString(order._id);
    const sellerId = idToString(order.sellerId);
    if (!sellerId) return;

    await this.createNotificationSafe({
      userId: sellerId,
      type: "order_placed",
      title: "New Order Received",
      message: `You have received a new order (${orderId}).`,
      link: `/dashboard/seller/sales`,
      dedupeKey: `order_placed:${orderId}:${sellerId}`,
    });
  }

  async notifyOrderStatusChanged(
    order: OrderEventDoc,
    nextStatus: string,
  ): Promise<void> {
    const orderId = idToString(order._id);
    const buyerId = idToString(order.buyerId);
    const sellerId = idToString(order.sellerId);

    const buyerLink = `/dashboard/user/orders/${orderId}`;
    const sellerLink = `/dashboard/seller/sales`;

    if (nextStatus === "confirmed" && buyerId) {
      await this.createNotificationSafe({
        userId: buyerId,
        type: "order_confirmed",
        title: "Order Confirmed",
        message: `Your order (${orderId}) has been confirmed by the seller.`,
        link: buyerLink,
        dedupeKey: `order_confirmed:${orderId}:${buyerId}`,
      });
      return;
    }

    if (nextStatus === "shipped" && buyerId) {
      await this.createNotificationSafe({
        userId: buyerId,
        type: "order_shipped",
        title: "Order Shipped",
        message: `Your order (${orderId}) has been shipped.`,
        link: buyerLink,
        dedupeKey: `order_shipped:${orderId}:${buyerId}`,
      });
      return;
    }

    if (nextStatus === "delivered" && sellerId) {
      await this.createNotificationSafe({
        userId: sellerId,
        type: "order_delivered",
        title: "Order Delivered",
        message: `Order (${orderId}) has been marked as delivered by the buyer.`,
        link: sellerLink,
        dedupeKey: `order_delivered:${orderId}:${sellerId}`,
      });
      return;
    }

    if (nextStatus === "cancelled" && buyerId) {
      await this.createNotificationSafe({
        userId: buyerId,
        type: "order_cancelled",
        title: "Order Cancelled",
        message: `Order (${orderId}) has been cancelled.`,
        link: buyerLink,
        dedupeKey: `order_cancelled:${orderId}:${buyerId}`,
      });
    }
  }

  async notifyPaymentStatusUpdated(
    order: OrderEventDoc,
    paymentStatus: string,
  ): Promise<void> {
    const orderId = idToString(order._id);
    const buyerId = idToString(order.buyerId);
    const sellerId = idToString(order.sellerId);

    if (paymentStatus === "paid") {
      await Promise.all([
        buyerId
          ? this.createNotificationSafe({
              userId: buyerId,
              type: "payment_success",
              title: "Payment Successful",
              message: `Your payment for order (${orderId}) was successful.`,
              link: `/dashboard/user/orders/${orderId}`,
              dedupeKey: `payment_success:${orderId}:${buyerId}`,
            })
          : Promise.resolve(null),
        sellerId
          ? this.createNotificationSafe({
              userId: sellerId,
              type: "payment_success",
              title: "Payment Received",
              message: `Payment received for order (${orderId}).`,
              link: `/dashboard/seller/sales`,
              dedupeKey: `payment_success:${orderId}:${sellerId}`,
            })
          : Promise.resolve(null),
      ]);
      return;
    }

    if (paymentStatus === "refunded") {
      await Promise.all([
        buyerId
          ? this.createNotificationSafe({
              userId: buyerId,
              type: "refund_initiated",
              title: "Refund Initiated",
              message: `A refund has been initiated for order (${orderId}).`,
              link: `/dashboard/user/orders/${orderId}`,
              dedupeKey: `refund_initiated:${orderId}:${buyerId}`,
            })
          : Promise.resolve(null),
        sellerId
          ? this.createNotificationSafe({
              userId: sellerId,
              type: "refund_initiated",
              title: "Order Refunded",
              message: `Order (${orderId}) has been refunded.`,
              link: `/dashboard/seller/sales`,
              dedupeKey: `refund_initiated:${orderId}:${sellerId}`,
            })
          : Promise.resolve(null),
      ]);
    }
  }

  async notifyReviewReceived(review: ReviewEventDoc): Promise<void> {
    const sellerId = idToString(review.sellerId);
    if (!sellerId) return;
    const reviewId = idToString(review._id);
    const orderId = idToString(review.orderId);

    await this.createNotificationSafe({
      userId: sellerId,
      type: "review_received",
      title: "New Review Received",
      message: `You received a ${review.rating}-star review for order (${orderId}).`,
      link: `/dashboard/seller`,
      dedupeKey: `review_received:${reviewId || orderId}:${sellerId}`,
    });
  }
}

export const notificationService = new NotificationService();
