import type { Request, Response } from 'express';
import * as contractService from '../services/contract.service';
import * as rentalRequestService from '../services/rentalRequest.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { getRequestContext } from '../utils/requestContext';
import type { z } from 'zod';
import type {
  createRentalRequestSchema,
  listHouseRentalRequestsQuerySchema,
  listMyRentalRequestsQuerySchema,
  rejectRentalRequestSchema,
} from '../validators/rentalRequest.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

const numberParam = (req: Request, name: string): number => Number(req.params[name]);

export const createRentalRequest = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof createRentalRequestSchema>;
  const result = await rentalRequestService.createRentalRequest(auth.userId, {
    roomId: numberParam(req, 'roomId'),
    appointmentDate: body.appointmentDate,
    quantityPeople: body.quantityPeople,
    expectedMoveInDate: body.expectedMoveInDate ?? null,
    note: body.note ?? null,
  });

  ApiResponse.success(res, { rentalRequest: result }, 'Đặt lịch xem phòng thành công.', 201);
};

export const listMyRentalRequests = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as z.infer<typeof listMyRentalRequestsQuerySchema>;
  const result = await rentalRequestService.listMyRentalRequests(auth.userId, query);

  ApiResponse.success(res, result, 'Lấy danh sách lịch xem phòng thành công.', 200);
};

export const listHouseRentalRequests = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = req.validatedQuery as z.infer<typeof listHouseRentalRequestsQuerySchema>;
  const result = await rentalRequestService.listHouseRentalRequests(
    numberParam(req, 'houseId'),
    query,
  );

  ApiResponse.success(res, result, 'Lấy danh sách lịch xem phòng thành công.', 200);
};

export const getHouseRentalRequestCounts = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = req.validatedQuery as z.infer<typeof listHouseRentalRequestsQuerySchema>;
  const counts = await rentalRequestService.getHouseRentalRequestCounts(
    numberParam(req, 'houseId'),
    query,
  );

  ApiResponse.success(res, { counts }, 'Lấy số lượng yêu cầu theo trạng thái thành công.', 200);
};

export const cancelRentalRequest = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await rentalRequestService.cancelRentalRequest(
    auth.userId,
    numberParam(req, 'requestId'),
  );

  ApiResponse.success(res, { rentalRequest: result }, 'Đã hủy lịch xem phòng.', 200);
};

export const confirmRentalRequest = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await rentalRequestService.confirmRentalRequest(
    auth.userId,
    numberParam(req, 'requestId'),
  );

  ApiResponse.success(res, { rentalRequest: result }, 'Đã xác nhận lịch xem phòng.', 200);
};

export const rejectRentalRequest = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as z.infer<typeof rejectRentalRequestSchema>;
  const result = await rentalRequestService.rejectRentalRequest(
    auth.userId,
    numberParam(req, 'requestId'),
    body.rejectReason,
  );

  ApiResponse.success(res, { rentalRequest: result }, 'Đã từ chối lịch xem phòng.', 200);
};

export const markRentalRequestViewed = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const result = await rentalRequestService.markRentalRequestViewed(
    auth.userId,
    numberParam(req, 'requestId'),
  );

  ApiResponse.success(res, { rentalRequest: result }, 'Đã đánh dấu khách đã xem phòng.', 200);
};

export const markRentalRequestNoShow = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const result = await rentalRequestService.markRentalRequestNoShow(
    auth.userId,
    numberParam(req, 'requestId'),
  );

  ApiResponse.success(res, { rentalRequest: result }, 'Đã đánh dấu khách không đến.', 200);
};

export const acceptRentalRequestOccupant = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const result = await contractService.acceptRentalRequestAsOccupant(
    auth.userId,
    numberParam(req, 'requestId'),
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    result,
    'Đã chấp nhận yêu cầu xem phòng và thêm người ở.',
    200,
  );
};
