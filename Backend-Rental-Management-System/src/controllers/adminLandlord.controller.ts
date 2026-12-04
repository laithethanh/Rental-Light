import type { Request, Response } from 'express';
import {
  approveLandlordApplication,
  getLandlordApplicationDetail,
  listLandlordApplications,
  reinstateLandlord,
  rejectLandlordApplication,
  suspendLandlord,
  updateLandlordCommission,
} from '../services/adminLandlord.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { getRequestContext } from '../utils/requestContext';
import type {
  ListLandlordApplicationsQueryInput,
  RejectLandlordApplicationInput,
  SuspendLandlordInput,
  UpdateCommissionInput,
} from '../validators/adminLandlord.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

export const listApplications = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListLandlordApplicationsQueryInput;
  const result = await listLandlordApplications(query);

  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách hồ sơ chủ trọ thành công.',
  );
};

export const getApplicationDetail = async (req: Request, res: Response): Promise<void> => {
  const { userId } = req.params as unknown as { userId: number };
  const result = await getLandlordApplicationDetail(userId);

  ApiResponse.success(res, result, 'Lấy chi tiết hồ sơ chủ trọ thành công.', 200);
};

export const approveApplication = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { userId } = req.params as unknown as { userId: number };
  const result = await approveLandlordApplication(
    auth.userId,
    userId,
    getRequestContext(req),
  );

  ApiResponse.success(res, result, 'Duyệt hồ sơ chủ trọ thành công.', 200);
};

export const rejectApplication = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { userId } = req.params as unknown as { userId: number };
  const payload = req.body as RejectLandlordApplicationInput;
  const result = await rejectLandlordApplication(
    auth.userId,
    userId,
    payload.reason,
    getRequestContext(req),
  );

  ApiResponse.success(res, result, 'Từ chối hồ sơ chủ trọ thành công.', 200);
};

export const suspendApplication = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { userId } = req.params as unknown as { userId: number };
  const payload = req.body as SuspendLandlordInput;
  const result = await suspendLandlord(
    auth.userId,
    userId,
    payload.reason,
    getRequestContext(req),
  );

  ApiResponse.success(res, result, 'Đình chỉ tài khoản chủ trọ thành công.', 200);
};

export const reinstateApplication = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { userId } = req.params as unknown as { userId: number };
  const result = await reinstateLandlord(
    auth.userId,
    userId,
    getRequestContext(req),
  );

  ApiResponse.success(res, result, 'Phục hồi tài khoản chủ trọ thành công.', 200);
};

export const updateCommission = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { userId } = req.params as unknown as { userId: number };
  const payload = req.body as UpdateCommissionInput;
  const result = await updateLandlordCommission(
    auth.userId,
    userId,
    payload.commissionPercent,
    getRequestContext(req),
  );

  ApiResponse.success(res, result, 'Cập nhật hoa hồng chủ trọ thành công.', 200);
};
