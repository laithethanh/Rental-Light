import type { Request, Response } from 'express';
import * as maintenanceService from '../services/maintenance.service';
import * as billService from '../services/bill.service';
import { ApiResponse } from '../utils/ApiResponse';
import { appError } from '../utils/AppError';
import { getRequestContext } from '../utils/requestContext';
import type {
  AddMaintenanceImagesInput,
  AssignMaintenanceRequestInput,
  ChargeMaintenanceToTenantInput,
  CreateMaintenanceCommentInput,
  CreateMaintenanceRequestInput,
  ListHouseMaintenanceRequestsQuery,
  ListMyMaintenanceRequestsQuery,
  UpdateMaintenanceStatusInput,
} from '../validators/maintenance.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

const numberParam = (req: Request, name: string): number => Number(req.params[name]);

export const createMaintenanceRequest = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as CreateMaintenanceRequestInput;
  const result = await maintenanceService.createMaintenanceRequest(
    auth.userId,
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { maintenanceRequest: result }, 'Gửi yêu cầu bảo trì thành công.', 201);
};

export const listMyMaintenanceRequests = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as ListMyMaintenanceRequestsQuery;
  const result = await maintenanceService.listMyMaintenanceRequests(auth.userId, query);

  ApiResponse.paginated(
    res,
    result.items,
    result.page,
    result.limit,
    result.total,
    'Lấy danh sách yêu cầu bảo trì thành công.',
  );
};

export const listHouseMaintenanceRequests = async (
  req: Request,
  res: Response,
): Promise<void> => {
  requireAuth(req);
  const query = req.validatedQuery as ListHouseMaintenanceRequestsQuery;
  const result = await maintenanceService.listHouseMaintenanceRequests(
    numberParam(req, 'houseId'),
    query,
  );

  ApiResponse.paginated(
    res,
    result.items,
    result.page,
    result.limit,
    result.total,
    'Lấy danh sách yêu cầu bảo trì thành công.',
  );
};

export const getMaintenanceRequest = async (
  req: Request,
  res: Response,
): Promise<void> => {
  requireAuth(req);
  const result = await maintenanceService.getMaintenanceRequest(
    numberParam(req, 'requestId'),
  );

  ApiResponse.success(res, { maintenanceRequest: result }, 'Lấy chi tiết yêu cầu bảo trì thành công.');
};

export const assignMaintenanceRequest = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as AssignMaintenanceRequestInput;
  const result = await maintenanceService.assignMaintenanceRequest(
    auth.userId,
    numberParam(req, 'requestId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { maintenanceRequest: result }, 'Giao việc bảo trì thành công.');
};

export const updateMaintenanceStatus = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as UpdateMaintenanceStatusInput;
  const result = await maintenanceService.updateMaintenanceStatus(
    auth.userId,
    numberParam(req, 'requestId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { maintenanceRequest: result }, 'Cập nhật trạng thái bảo trì thành công.');
};

export const cancelMaintenanceRequest = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const result = await maintenanceService.cancelMaintenanceRequest(
    auth.userId,
    numberParam(req, 'requestId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { maintenanceRequest: result }, 'Đã hủy yêu cầu bảo trì.');
};

export const addMaintenanceComment = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as CreateMaintenanceCommentInput;
  const result = await maintenanceService.addMaintenanceComment(
    auth.userId,
    numberParam(req, 'requestId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { comment: result }, 'Bình luận thành công.', 201);
};

export const addMaintenanceImages = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as AddMaintenanceImagesInput;
  const result = await maintenanceService.addMaintenanceImages(
    auth.userId,
    numberParam(req, 'requestId'),
    body.imageMediaIds,
  );

  ApiResponse.success(
    res,
    { maintenanceRequest: result },
    'Thêm ảnh yêu cầu bảo trì thành công.',
    201,
  );
};

export const chargeMaintenanceToTenant = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as ChargeMaintenanceToTenantInput;
  const result = await maintenanceService.chargeMaintenanceToTenant(
    auth.userId,
    numberParam(req, 'requestId'),
    body,
    getRequestContext(req),
  );
  const bill = await billService.getBill(result.billId, {
    userId: auth.userId,
    canManage: true,
  });

  ApiResponse.success(
    res,
    { ...bill, created: result.created },
    result.created
      ? 'Lập hóa đơn chi phí bảo trì thành công.'
      : 'Hóa đơn chi phí bảo trì đã được lập trước đó.',
    result.created ? 201 : 200,
  );
};
