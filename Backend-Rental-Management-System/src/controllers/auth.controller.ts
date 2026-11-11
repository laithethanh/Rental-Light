import type { Request, Response } from 'express';
import {
  register as registerUser,
  requestOtp as requestOtpService,
} from '../services/auth.service';
import { verifyTurnstileToken } from '../services/turnstile.service';
import { ApiResponse } from '../utils/ApiResponse';
import type { OtpRequestInput, RegisterInput } from '../validators/auth.validator';

export const requestOtp = async (req: Request, res: Response): Promise<void> => {
  const payload = req.body as OtpRequestInput;

  await verifyTurnstileToken(payload.turnstileToken, req.ip);

  const result = await requestOtpService(payload);

  ApiResponse.success(res, result, 'Mã OTP đã được gửi.', 200);
};

export const register = async (req: Request, res: Response): Promise<void> => {
  const payload = req.body as RegisterInput;

  const result = await registerUser(payload);

  ApiResponse.success(res, result, 'Đăng ký thành công.', 201);
};

export const login = async (_req: Request, _res: Response): Promise<void> => {};

export const refresh = async (_req: Request, _res: Response): Promise<void> => {};

export const logout = async (_req: Request, _res: Response): Promise<void> => {};

export const logoutAll = async (_req: Request, _res: Response): Promise<void> => {};
