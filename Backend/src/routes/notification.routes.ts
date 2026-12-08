import { Router } from 'express';
import * as controller from '../controllers/notification.controller';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  notificationReadRateLimiter,
  notificationWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import {
  validateBody,
  validateParams,
  validateQuery,
} from '../middleware/validate.middleware';
import {
  deviceTokenParamSchema,
  listNotificationsQuerySchema,
  notificationIdParamSchema,
  registerDeviceTokenSchema,
} from '../validators/notification.validator';

const router = Router();

router.get(
  '/me/notifications',
  authenticate,
  requireActiveUser,
  notificationReadRateLimiter,
  validateQuery(listNotificationsQuerySchema),
  controller.listNotifications,
);

router.get(
  '/me/notifications/unread-count',
  authenticate,
  requireActiveUser,
  notificationReadRateLimiter,
  controller.getUnreadCount,
);

router.post(
  '/me/notifications/read-all',
  authenticate,
  requireActiveUser,
  notificationWriteRateLimiter,
  controller.markAllNotificationsRead,
);

router.post(
  '/me/notifications/:notificationId/read',
  authenticate,
  requireActiveUser,
  notificationWriteRateLimiter,
  validateParams(notificationIdParamSchema),
  controller.markNotificationRead,
);

router.post(
  '/me/device-tokens',
  authenticate,
  requireActiveUser,
  notificationWriteRateLimiter,
  validateBody(registerDeviceTokenSchema),
  controller.registerDeviceToken,
);

router.delete(
  '/me/device-tokens/:token',
  authenticate,
  requireActiveUser,
  notificationWriteRateLimiter,
  validateParams(deviceTokenParamSchema),
  controller.unregisterDeviceToken,
);

export default router;
