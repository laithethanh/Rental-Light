import type { Request, Response } from 'express';
import { getMyIdentity, upsertMyIdentity } from '../services/identity.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { getRequestContext } from '../utils/requestContext';
import type { UpsertIdentityInput } from '../validators/identity.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

export const getIdentity = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const identity = await getMyIdentity(auth.userId);

  ApiResponse.success(res, { identity }, 'Lấy thông tin định danh thành công.', 200);
};

export const updateIdentity = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as UpsertIdentityInput;
  const identity = await upsertMyIdentity(auth.userId, payload, getRequestContext(req));

  ApiResponse.success(res, { identity }, 'Cập nhật thông tin định danh thành công.', 200);
};
