import type { Request, Response } from 'express';
import type { z } from 'zod';
import * as settlementService from '../services/settlement.service';
import { ApiResponse } from '../utils/ApiResponse';
import { appError } from '../utils/AppError';
import { getRequestContext } from '../utils/requestContext';
import type {
  createSettlementSchema,
  updateSettlementSchema,
} from '../validators/settlement.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

const numberParam = (req: Request, name: string): number => Number(req.params[name]);

export const getContractSettlement = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const settlement = await settlementService.getContractSettlement(
    numberParam(req, 'contractId'),
  );

  ApiResponse.success(
    res,
    { settlement },
    'Lấy thông tin quyết toán thành công.',
    200,
  );
};

export const createSettlement = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createSettlementSchema>;
  const settlement = await settlementService.createSettlement(
    auth.userId,
    numberParam(req, 'contractId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { settlement }, 'Đã lập bản quyết toán.', 201);
};

export const updateSettlement = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof updateSettlementSchema>;
  const settlement = await settlementService.updateSettlement(
    auth.userId,
    numberParam(req, 'settlementId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { settlement }, 'Đã cập nhật bản quyết toán.', 200);
};

export const confirmSettlement = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const settlement = await settlementService.confirmSettlement(
    auth.userId,
    numberParam(req, 'settlementId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { settlement }, 'Đã xác nhận bản quyết toán.', 200);
};

export const completeSettlement = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const settlement = await settlementService.completeSettlement(
    auth.userId,
    numberParam(req, 'settlementId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { settlement }, 'Đã hoàn tất quyết toán.', 200);
};
