import type { Request, Response } from 'express';
import * as payoutService from '../services/payout.service';
import * as refundService from '../services/refund.service';
import { ApiResponse } from '../utils/ApiResponse';
import { appError } from '../utils/AppError';
import { getRequestContext } from '../utils/requestContext';
import type {
  CreateLandlordPayoutInput,
  CreatePaymentRefundInput,
  ListLandlordPayoutsQuery,
  ListMyPayoutRecoveriesQuery,
  ListMyPayoutsQuery,
  ListPaymentRefundsQuery,
  ListPayoutRecoveriesQuery,
  UpdateLandlordPayoutStatusInput,
  UpdatePaymentRefundStatusInput,
  UpdatePayoutRecoveryStatusInput,
} from '../validators/finance.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) throw appError('UNAUTHENTICATED');
  return req.auth;
};

const idempotencyKeyOf = (req: Request): string =>
  req.header('Idempotency-Key') ?? '';

export const createPaymentRefund = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as CreatePaymentRefundInput;
  const result = await refundService.createPaymentRefund(
    auth.userId,
    body,
    idempotencyKeyOf(req),
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    { refund: result.refund, replayed: result.replayed },
    'Tạo yêu cầu hoàn tiền thành công.',
    201,
  );
};

export const listPaymentRefunds = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = req.validatedQuery as ListPaymentRefundsQuery;
  const result = await refundService.listPaymentRefunds(query);

  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách yêu cầu hoàn tiền thành công.',
  );
};

export const getPaymentRefund = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const refund = await refundService.getPaymentRefundDetail(
    Number(req.params.refundId),
  );

  ApiResponse.success(res, { refund }, 'Lấy thông tin hoàn tiền thành công.', 200);
};

export const updatePaymentRefundStatus = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as UpdatePaymentRefundStatusInput;
  const refund = await refundService.updatePaymentRefundStatus(
    auth.userId,
    Number(req.params.refundId),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { refund }, 'Cập nhật trạng thái hoàn tiền thành công.', 200);
};

export const createLandlordPayout = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as CreateLandlordPayoutInput;
  const result = await payoutService.createLandlordPayout(
    auth.userId,
    Number(req.params.userId),
    body,
    idempotencyKeyOf(req),
    getRequestContext(req),
  );

  ApiResponse.success(
    res,
    { payout: result.payout, replayed: result.replayed },
    'Tạo kỳ chi trả thành công.',
    201,
  );
};

export const listLandlordPayouts = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = req.validatedQuery as ListLandlordPayoutsQuery;
  const result = await payoutService.listLandlordPayouts(query);

  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách kỳ chi trả thành công.',
  );
};

export const getLandlordPayout = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const payout = await payoutService.getLandlordPayoutDetail(
    Number(req.params.payoutId),
  );

  ApiResponse.success(res, { payout }, 'Lấy thông tin kỳ chi trả thành công.', 200);
};

export const updateLandlordPayoutStatus = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as UpdateLandlordPayoutStatusInput;
  const payout = await payoutService.updateLandlordPayoutStatus(
    auth.userId,
    Number(req.params.payoutId),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { payout }, 'Cập nhật trạng thái kỳ chi trả thành công.', 200);
};

export const listPayoutRecoveries = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = req.validatedQuery as ListPayoutRecoveriesQuery;
  const result = await payoutService.listPayoutRecoveries(query);

  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách khoản thu hồi thành công.',
  );
};

export const getPayoutRecovery = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const recovery = await payoutService.getPayoutRecoveryDetail(
    Number(req.params.recoveryId),
  );

  ApiResponse.success(res, { recovery }, 'Lấy thông tin khoản thu hồi thành công.', 200);
};

export const updatePayoutRecoveryStatus = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const body = req.body as UpdatePayoutRecoveryStatusInput;
  const recovery = await payoutService.updatePayoutRecoveryStatus(
    auth.userId,
    Number(req.params.recoveryId),
    body,
    getRequestContext(req),
  );

  ApiResponse.success(res, { recovery }, 'Cập nhật trạng thái khoản thu hồi thành công.', 200);
};

export const listMyPayouts = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as ListMyPayoutsQuery;
  const result = await payoutService.listMyPayouts(auth.userId, query);

  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách kỳ chi trả của tôi thành công.',
  );
};

export const getMyPayout = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const payout = await payoutService.getMyPayoutDetail(
    auth.userId,
    Number(req.params.payoutId),
  );

  ApiResponse.success(res, { payout }, 'Lấy thông tin kỳ chi trả thành công.', 200);
};

export const listMyPayoutRecoveries = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as ListMyPayoutRecoveriesQuery;
  const result = await payoutService.listMyPayoutRecoveries(auth.userId, query);

  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách khoản thu hồi của tôi thành công.',
  );
};
