import type { Request, Response } from 'express';
import * as billService from '../services/bill.service';
import * as meterReadingService from '../services/meterReading.service';
import { isPermissionGranted, matchingPermissionGrants } from '../middleware/permissionPolicy';
import { PERMISSION_CODES } from '../constants/rbac';
import { getResourceScope } from '../services/resourceScope.service';
import { ApiResponse } from '../utils/ApiResponse';
import { appError } from '../utils/AppError';
import { getRequestContext } from '../utils/requestContext';
import type {
  BulkReadingsInput,
  CancelBillInput,
  CreateAdhocBillInput,
  GenerateBillsInput,
  IssueBillsInput,
  ListBillsQuery,
  ListReadingsQuery,
  MyBillsQuery,
  UpdateBillInput,
  UpsertRoomReadingsInput,
} from '../validators/billing.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

const numberParam = (req: Request, name: string): number => Number(req.params[name]);

const canManageBill = async (req: Request, billId: number): Promise<boolean> => {
  const auth = requireAuth(req);
  const scope = await getResourceScope(req, 'bill', billId);

  if (scope === null) {
    return false;
  }

  const grants = matchingPermissionGrants(
    req.rbac?.permissions ?? [],
    PERMISSION_CODES.BILL_MANAGE,
  );

  return isPermissionGranted(grants, auth.userId, scope);
};

export const listHouseReadings = async (req: Request, res: Response): Promise<void> => {
  requireAuth(req);
  const query = req.validatedQuery as ListReadingsQuery;
  const readings = await meterReadingService.listHouseReadings(
    numberParam(req, 'houseId'),
    query,
  );

  ApiResponse.success(res, { readings }, 'Lấy danh sách chỉ số thành công.');
};

export const upsertRoomReadings = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as UpsertRoomReadingsInput;
  const readings = await meterReadingService.upsertRoomReadings(
    auth.userId,
    numberParam(req, 'roomId'),
    body,
  );

  ApiResponse.success(res, { readings }, 'Ghi chỉ số điện nước thành công.');
};

export const upsertBulkReadings = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as BulkReadingsInput;
  const readings = await meterReadingService.upsertBulkReadings(
    auth.userId,
    numberParam(req, 'houseId'),
    body,
  );

  ApiResponse.success(res, { readings }, 'Ghi chỉ số điện nước thành công.');
};

export const generateBills = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as GenerateBillsInput;
  const result = await billService.generateMonthlyBills(
    auth.userId,
    numberParam(req, 'houseId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    result,
    result.dryRun ? 'Tính trước hóa đơn thành công.' : 'Tạo hóa đơn thành công.',
    201,
  );
};

export const listHouseBills = async (req: Request, res: Response): Promise<void> => {
  requireAuth(req);
  const query = req.validatedQuery as ListBillsQuery;
  const result = await billService.listHouseBills(numberParam(req, 'houseId'), query);

  ApiResponse.paginated(
    res,
    result.items,
    result.page,
    result.limit,
    result.total,
    'Lấy danh sách hóa đơn thành công.',
  );
};

export const listMyBills = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as MyBillsQuery;
  const result = await billService.listMyBills(auth.userId, query);

  ApiResponse.paginated(
    res,
    result.items,
    result.page,
    result.limit,
    result.total,
    'Lấy danh sách hóa đơn thành công.',
  );
};

export const getBill = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const billId = numberParam(req, 'billId');
  const result = await billService.getBill(billId, {
    userId: auth.userId,
    canManage: await canManageBill(req, billId),
  });

  ApiResponse.success(res, result, 'Lấy chi tiết hóa đơn thành công.');
};

export const updateBill = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const billId = numberParam(req, 'billId');

  await billService.updateBill(
    auth.userId,
    billId,
    req.body as UpdateBillInput,
    getRequestContext(req),
  );

  ApiResponse.success(res, await billService.getBill(billId), 'Cập nhật hóa đơn thành công.');
};

export const issueBill = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const billId = numberParam(req, 'billId');

  await billService.issueBill(auth.userId, billId, getRequestContext(req));

  ApiResponse.success(res, await billService.getBill(billId), 'Phát hành hóa đơn thành công.');
};

export const issueHouseBills = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as IssueBillsInput;
  const result = await billService.issueHouseBills(
    auth.userId,
    numberParam(req, 'houseId'),
    body.billIds,
    getRequestContext(req),
  );

  ApiResponse.success(res, result, 'Phát hành hóa đơn thành công.');
};

export const cancelBill = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const billId = numberParam(req, 'billId');
  const body = req.body as CancelBillInput;

  await billService.cancelBill(auth.userId, billId, body.reason, getRequestContext(req));

  ApiResponse.success(res, await billService.getBill(billId), 'Hủy hóa đơn thành công.');
};

export const createAdhocBill = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const contractId = numberParam(req, 'contractId');
  const body = req.body as CreateAdhocBillInput;
  const billId = await billService.createAdhocBill(
    auth.userId,
    contractId,
    body,
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    await billService.getBill(billId),
    'Tạo hóa đơn phát sinh thành công.',
    201,
  );
};
