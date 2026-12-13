import type { Request, Response } from 'express';
import * as settingsService from '../services/settings.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import type { UpdateSettingsInput } from '../validators/settings.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) throw appError('UNAUTHENTICATED');
  return req.auth;
};

export const getSettings = async (_req: Request, res: Response): Promise<void> => {
  const settings = await settingsService.getSettings();
  ApiResponse.success(res, { settings }, 'Lấy cấu hình hệ thống thành công.', 200);
};

export const updateSettings = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await settingsService.updateSettings({
    adminId: auth.userId,
    values: req.body as UpdateSettingsInput,
    context: {
      ipAddress: req.ip ?? null,
      userAgent: req.header('user-agent') ?? null,
    },
  });
  ApiResponse.success(res, result, 'Cập nhật cấu hình hệ thống thành công.', 200);
};
