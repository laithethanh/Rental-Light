import { z } from 'zod';
import { DEVICE_PLATFORMS, NOTIFICATION_TYPES } from '../models';

const positiveId = z.coerce.number().int().positive();
const cursor = z.string().trim().min(1).max(512);

export const notificationIdParamSchema = z.object({ notificationId: positiveId });

export const listNotificationsQuerySchema = z.object({
  cursor: cursor.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  isRead: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .optional(),
  type: z.enum(NOTIFICATION_TYPES).optional(),
});

export const registerDeviceTokenSchema = z.object({
  token: z.string().trim().min(1).max(255),
  platform: z.enum(DEVICE_PLATFORMS),
});

export const deviceTokenParamSchema = z.object({
  token: z.string().trim().min(1).max(255),
});
