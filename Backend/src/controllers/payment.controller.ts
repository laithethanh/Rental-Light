import type { Request, Response } from 'express';
import type { z } from 'zod';
import * as paymentService from '../services/payment.service';
import { ApiResponse } from '../utils/ApiResponse';
import { appError } from '../utils/AppError';
import { getRequestContext } from '../utils/requestContext';
import type {
  billPaymentsQuerySchema,
  cashBillPaymentSchema,
  createCashPaymentSchema,
  createPaymentSchema,
  listHousePaymentsQuerySchema,
  listMyPaymentsQuerySchema,
  receivablesQuerySchema,
  rejectPaymentSchema,
} from '../validators/payment.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

const numberParam = (req: Request, name: string): number => Number(req.params[name]);

export const createPayment = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createPaymentSchema>;
  const idempotencyKey = req.header('Idempotency-Key');

  if (idempotencyKey === undefined || idempotencyKey.trim() === '') {
    throw appError('IDEMPOTENCY_KEY_REQUIRED');
  }

  const result = await paymentService.createPayment(
    auth.userId,
    body,
    idempotencyKey,
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    { payment: result.payment },
    result.replayed
      ? 'Yêu cầu đã được xử lý trước đó.'
      : 'Đã ghi nhận báo thanh toán.',
    result.replayed ? 200 : 201,
  );
};

export const listMyPayments = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as z.infer<typeof listMyPaymentsQuerySchema>;
  const result = await paymentService.listMyPayments(auth.userId, query);

  ApiResponse.success(res, result, 'Lấy danh sách thanh toán thành công.', 200);
};

export const listHousePayments = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as z.infer<typeof listHousePaymentsQuerySchema>;
  const result = await paymentService.listHousePayments(
    numberParam(req, 'houseId'),
    query,
  );

  ApiResponse.success(res, result, 'Lấy danh sách thanh toán thành công.', 200);
};

export const getPayment = async (req: Request, res: Response): Promise<void> => {
  const payment = await paymentService.getPaymentDetail(numberParam(req, 'paymentId'));

  ApiResponse.success(res, { payment }, 'Lấy thông tin thanh toán thành công.', 200);
};

export const confirmPayment = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payment = await paymentService.confirmPayment(
    auth.userId,
    numberParam(req, 'paymentId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { payment }, 'Đã xác nhận thanh toán.', 200);
};

export const rejectPayment = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof rejectPaymentSchema>;
  const payment = await paymentService.rejectPayment(
    auth.userId,
    numberParam(req, 'paymentId'),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { payment }, 'Đã từ chối thanh toán.', 200);
};

export const cancelPayment = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payment = await paymentService.cancelPayment(
    auth.userId,
    numberParam(req, 'paymentId'),
    getRequestContext(req),
  );

  ApiResponse.success(res, { payment }, 'Đã hủy báo thanh toán.', 200);
};

export const createCashPayment = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createCashPaymentSchema>;
  const idempotencyKey = req.header('Idempotency-Key');

  if (idempotencyKey === undefined || idempotencyKey.trim() === '') {
    throw appError('IDEMPOTENCY_KEY_REQUIRED');
  }

  const result = await paymentService.createCashPayment(
    auth.userId,
    numberParam(req, 'houseId'),
    body,
    idempotencyKey,
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    { payment: result.payment },
    result.replayed
      ? 'Yêu cầu đã được xử lý trước đó.'
      : 'Đã ghi nhận thanh toán tiền mặt.',
    result.replayed ? 200 : 201,
  );
};

export const createBillCashPayment = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof cashBillPaymentSchema>;
  const idempotencyKey = req.header('Idempotency-Key');

  if (idempotencyKey === undefined || idempotencyKey.trim() === '') {
    throw appError('IDEMPOTENCY_KEY_REQUIRED');
  }

  const result = await paymentService.createBillCashPayment(
    auth.userId,
    numberParam(req, 'billId'),
    body,
    idempotencyKey,
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    { payment: result.payment },
    result.replayed
      ? 'Yêu cầu đã được xử lý trước đó.'
      : 'Đã ghi nhận thanh toán tiền mặt.',
    result.replayed ? 200 : 201,
  );
};

export const listBillPayments = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = req.validatedQuery as z.infer<typeof billPaymentsQuerySchema>;
  const result = await paymentService.listBillPayments(
    numberParam(req, 'billId'),
    query,
  );

  ApiResponse.success(res, result, 'Lấy danh sách thanh toán thành công.', 200);
};

export const getPaymentReceipt = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const receipt = await paymentService.getPaymentReceipt(
    numberParam(req, 'paymentId'),
  );

  ApiResponse.success(res, receipt, 'Lấy biên lai thanh toán thành công.', 200);
};

export const listHouseReceivables = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = req.validatedQuery as z.infer<typeof receivablesQuerySchema>;
  const result = await paymentService.listHouseReceivables(
    numberParam(req, 'houseId'),
    query,
  );

  ApiResponse.success(res, result, 'Lấy công nợ của nhà thành công.', 200);
};
