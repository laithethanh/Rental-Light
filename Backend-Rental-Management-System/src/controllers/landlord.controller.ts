import type { Request, Response } from 'express';
import {
  getMyLandlordProfile,
  submitLandlordApplication,
  updateMyLandlordProfile,
} from '../services/landlord.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { getRequestContext } from '../utils/requestContext';
import type {
  SubmitLandlordApplicationInput,
  UpdateLandlordProfileInput,
} from '../validators/landlord.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

export const getLandlordProfile = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await getMyLandlordProfile(auth.userId);

  ApiResponse.success(res, result, 'Lấy hồ sơ chủ trọ thành công.', 200);
};

export const submitApplication = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as SubmitLandlordApplicationInput;
  const profile = await submitLandlordApplication(
    auth.userId,
    payload,
    getRequestContext(req),
  );

  ApiResponse.success(res, { profile }, 'Gửi hồ sơ chủ trọ thành công.', 201);
};

export const updateLandlordProfile = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as UpdateLandlordProfileInput;
  const profile = await updateMyLandlordProfile(
    auth.userId,
    payload,
    getRequestContext(req),
  );

  ApiResponse.success(res, { profile }, 'Cập nhật hồ sơ chủ trọ thành công.', 200);
};
