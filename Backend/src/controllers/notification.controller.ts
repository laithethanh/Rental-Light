import type { Request, Response } from 'express';
import * as notificationService from '../services/notification.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import type { z } from 'zod';
import type {
  deviceTokenParamSchema,
  listNotificationsQuerySchema,
  registerDeviceTokenSchema,
} from '../validators/notification.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

const numberParam = (req: Request, name: string): number => Number(req.params[name]);

export const listNotifications = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as z.infer<typeof listNotificationsQuerySchema>;
  const result = await notificationService.listMyNotifications(auth.userId, query);

  ApiResponse.success(res, result, 'Lấy danh sách thông báo thành công.', 200);
};

export const getUnreadCount = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await notificationService.getUnreadNotificationCount(auth.userId);

  ApiResponse.success(res, result, 'Lấy số thông báo chưa đọc thành công.', 200);
};

export const markNotificationRead = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await notificationService.markNotificationRead(
    auth.userId,
    numberParam(req, 'notificationId'),
  );

  ApiResponse.success(res, result, 'Đã đánh dấu thông báo là đã đọc.', 200);
};

export const markAllNotificationsRead = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const result = await notificationService.markAllNotificationsRead(auth.userId);

  ApiResponse.success(res, result, 'Đã đánh dấu tất cả thông báo là đã đọc.', 200);
};

export const registerDeviceToken = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof registerDeviceTokenSchema>;
  const result = await notificationService.registerDeviceToken(
    auth.userId,
    body.token,
    body.platform,
    new Date(),
  );

  ApiResponse.success(res, { deviceToken: result }, 'Đăng ký token thiết bị thành công.', 201);
};

export const unregisterDeviceToken = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const params = req.params as z.infer<typeof deviceTokenParamSchema>;
  await notificationService.unregisterDeviceToken(auth.userId, params.token);

  res.status(204).end();
};
