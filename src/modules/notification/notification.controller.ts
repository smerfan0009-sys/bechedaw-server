import type { NextFunction, Request, Response } from "express";
import { sendSuccess, sendError } from "../../lib/api-response.js";
import { notificationService } from "./notification.service.js";

export async function listNotifications(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return sendError(res, 401, "UNAUTHORIZED", "Authentication required");
    }

    const query = req.query as unknown as {
      unreadOnly?: boolean;
      page?: number;
      limit?: number;
    };

    const result = await notificationService.listNotifications(req.user.id, {
      unreadOnly: Boolean(query.unreadOnly),
      page: Number(query.page ?? 1),
      limit: Number(query.limit ?? 20),
    });

    return sendSuccess(res, result);
  } catch (error) {
    next(error);
  }
}

export async function getUnreadNotificationCount(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return sendError(res, 401, "UNAUTHORIZED", "Authentication required");
    }

    const unreadCount = await notificationService.getUnreadCount(req.user.id);
    return sendSuccess(res, { unreadCount });
  } catch (error) {
    next(error);
  }
}

export async function markNotificationAsRead(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return sendError(res, 401, "UNAUTHORIZED", "Authentication required");
    }

    const id = (req.params as { id: string }).id;
    const notification = await notificationService.markAsRead(req.user.id, id);
    return sendSuccess(res, notification);
  } catch (error) {
    next(error);
  }
}

export async function markAllNotificationsAsRead(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return sendError(res, 401, "UNAUTHORIZED", "Authentication required");
    }

    const updated = await notificationService.markAllAsRead(req.user.id);
    return sendSuccess(res, { updated });
  } catch (error) {
    next(error);
  }
}

export async function deleteNotification(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  try {
    if (!req.user) {
      return sendError(res, 401, "UNAUTHORIZED", "Authentication required");
    }

    const id = (req.params as { id: string }).id;
    const deleted = await notificationService.deleteNotification(req.user.id, id);
    if (!deleted) {
      return sendError(res, 404, "NOTIFICATION_NOT_FOUND", "Notification not found");
    }
    return sendSuccess(res, { deleted });
  } catch (error) {
    next(error);
  }
}
