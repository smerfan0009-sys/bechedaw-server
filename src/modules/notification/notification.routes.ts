import { Router } from "express";
import { requireAuth } from "../../middleware/require-auth.js";
import {
  listNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "./notification.controller.js";
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
} from "./notification.validation.js";
import { validateParams, validateQuery } from "../../middleware/validate.js";

const router = Router();

router.use(requireAuth);

router.get(
  "/",
  validateQuery(listNotificationsQuerySchema),
  listNotifications,
);

router.get("/unread-count", getUnreadNotificationCount);

router.patch("/read-all", markAllNotificationsAsRead);

router.patch(
  "/:id/read",
  validateParams(notificationIdParamSchema),
  markNotificationAsRead,
);

export const notificationRouter = router;
