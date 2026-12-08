import type { Request, Response } from 'express';
import type { z } from 'zod';
import * as moveOutService from '../services/moveOut.service';
import { ApiResponse } from '../utils/ApiResponse';
import { appError } from '../utils/AppError';
import { getRequestContext } from '../utils/requestContext';
import type {
  createMoveOutRequestSchema,
  rejectMoveOutRequestSchema,
} from '../validators/moveOut.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

const numberParam = (req: Request, name: string): number => Number(req.params[name]);

export const createMoveOutRequest = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createMoveOutRequestSchema>;
  const request = await moveOutService.createMoveOutRequest(
    auth.userId,
    numberParam(req, 'contractId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { request }, 'Đã gửi yêu cầu trả phòng.', 201);
};

export const listMoveOutRequests = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const requests = await moveOutService.listMoveOutRequests(
    numberParam(req, 'contractId'),
  );

  ApiResponse.success(
    res,
    { requests },
    'Lấy danh sách yêu cầu trả phòng thành công.',
    200,
  );
};

export const cancelMoveOutRequest = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const request = await moveOutService.cancelMoveOutRequest(
    auth.userId,
    numberParam(req, 'requestId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { request }, 'Đã hủy yêu cầu trả phòng.', 200);
};

export const approveMoveOutRequest = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const request = await moveOutService.approveMoveOutRequest(
    auth.userId,
    numberParam(req, 'requestId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { request }, 'Đã duyệt yêu cầu trả phòng.', 200);
};

export const rejectMoveOutRequest = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof rejectMoveOutRequestSchema>;
  const request = await moveOutService.rejectMoveOutRequest(
    auth.userId,
    numberParam(req, 'requestId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { request }, 'Đã từ chối yêu cầu trả phòng.', 200);
};
