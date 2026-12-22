import type { Request, Response } from 'express';
import type { z } from 'zod';
import * as depositService from '../services/deposit.service';
import { ApiResponse } from '../utils/ApiResponse';
import { appError } from '../utils/AppError';
import { getRequestContext } from '../utils/requestContext';
import type {
  createHouseDepositSchema,
  createRefundTransferSchema,
  createRoomDepositSchema,
  forfeitDepositSchema,
  listHouseDepositsQuerySchema,
  listMyDepositsQuerySchema,
  updateRefundTransferSchema,
} from '../validators/deposit.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

const numberParam = (req: Request, name: string): number => Number(req.params[name]);

const idempotencyKeyOf = (req: Request): string =>
  req.header('Idempotency-Key') ?? '';

export const createRoomDeposit = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createRoomDepositSchema>;
  const deposit = await depositService.createRoomDeposit(
    auth.userId,
    numberParam(req, 'roomId'),
    body.rentalRequestId ?? null,
    getRequestContext(req),
  );

  ApiResponse.success(res, { deposit }, 'Đã tạo cọc giữ phòng.', 201);
};

export const createHouseDeposit = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createHouseDepositSchema>;
  const deposit = await depositService.createHouseDeposit(
    auth.userId,
    numberParam(req, 'houseId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { deposit }, 'Đã tạo cọc giữ phòng cho khách.', 201);
};

export const listMyDeposits = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as z.infer<typeof listMyDepositsQuerySchema>;
  const result = await depositService.listMyDeposits(auth.userId, query);

  ApiResponse.success(res, result, 'Lấy danh sách cọc thành công.', 200);
};

export const listHouseDeposits = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as z.infer<typeof listHouseDepositsQuerySchema>;
  const result = await depositService.listHouseDeposits(
    numberParam(req, 'houseId'),
    query,
  );

  ApiResponse.success(res, result, 'Lấy danh sách cọc thành công.', 200);
};

export const getHouseDepositCounts = async (req: Request, res: Response): Promise<void> => {
  const counts = await depositService.getHouseDepositCounts(numberParam(req, 'houseId'));

  ApiResponse.success(res, { counts }, 'Lấy số lượng cọc theo trạng thái thành công.', 200);
};

export const getDeposit = async (req: Request, res: Response): Promise<void> => {
  const deposit = await depositService.getDepositDetail(numberParam(req, 'depositId'));

  ApiResponse.success(res, { deposit }, 'Lấy thông tin cọc thành công.', 200);
};

export const cancelDeposit = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const deposit = await depositService.cancelDeposit(
    auth.userId,
    numberParam(req, 'depositId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { deposit }, 'Đã hủy cọc.', 200);
};

export const forfeitDeposit = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof forfeitDepositSchema>;
  const deposit = await depositService.forfeitDeposit(
    auth.userId,
    numberParam(req, 'depositId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { deposit }, 'Đã ghi nhận tịch thu cọc.', 200);
};

export const createRefundTransfer = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createRefundTransferSchema>;
  const result = await depositService.createRefundTransfer(
    auth.userId,
    numberParam(req, 'depositId'),
    body,
    idempotencyKeyOf(req),
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    { transfer: result.transfer, replayed: result.replayed },
    result.replayed
      ? 'Yêu cầu đã được xử lý trước đó.'
      : 'Đã ghi nhận lệnh hoàn cọc.',
    result.replayed ? 200 : 201,
  );
};

export const updateRefundTransfer = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof updateRefundTransferSchema>;
  const result = await depositService.updateRefundTransfer(
    auth.userId,
    numberParam(req, 'transferId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, result, 'Đã cập nhật lệnh hoàn cọc.', 200);
};
