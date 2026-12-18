import type { Request, Response } from 'express';
import * as subscriptionService from '../services/subscription.service';
import * as subscriptionPaymentService from '../services/subscriptionPayment.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import type {
  ListAdminSubscriptionInvoicesQuery,
  ListAdminSubscriptionsQuery,
} from '../validators/subscription.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) throw appError('UNAUTHENTICATED');
  return req.auth;
};

const param = <T extends Record<string, number | string>>(req: Request): T =>
  req.params as unknown as T;

const idempotencyKeyOf = (req: Request): string => {
  const key = req.get('Idempotency-Key')?.trim();

  if (key === undefined || key.length < 8 || key.length > 64) {
    throw appError('IDEMPOTENCY_KEY_REQUIRED');
  }

  return key;
};

export const getSubscriptionPricing = async (
  _req: Request,
  res: Response,
): Promise<void> => {
  const pricing = await subscriptionService.getSubscriptionPricing();
  ApiResponse.success(
    res,
    { pricing },
    'Lấy bảng giá phí quản lý thành công.',
    200,
  );
};

export const listLandlordSubscriptions = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const subscriptions = await subscriptionService.listLandlordSubscriptions(
    auth.userId,
  );
  ApiResponse.success(
    res,
    { subscriptions },
    'Lấy tình trạng phí quản lý thành công.',
    200,
  );
};

export const getLandlordSubscription = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const auth = requireAuth(req);
  const { houseId } = param<{ houseId: number }>(req);
  const subscription = await subscriptionService.getLandlordSubscription(
    auth.userId,
    houseId,
  );
  ApiResponse.success(
    res,
    { subscription },
    'Lấy tình trạng phí quản lý thành công.',
    200,
  );
};

export const listAdminSubscriptions = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = req.validatedQuery as ListAdminSubscriptionsQuery;
  const result = await subscriptionService.listAdminSubscriptions(query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách phí quản lý thành công.',
  );
};

export const listAdminSubscriptionInvoices = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const query = req.validatedQuery as ListAdminSubscriptionInvoicesQuery;
  const result = await subscriptionService.listAdminSubscriptionInvoices(query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách hoá đơn phí quản lý thành công.',
  );
};

export const getAdminSubscription = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { subscriptionId } = param<{ subscriptionId: number }>(req);
  const subscription = await subscriptionService.getAdminSubscription(
    subscriptionId,
  );
  ApiResponse.success(
    res,
    { subscription },
    'Lấy thông tin phí quản lý thành công.',
    200,
  );
};

export const syncSubscriptions = async (
  req: Request,
  res: Response,
): Promise<void> => {
  const { houseId } = req.validatedQuery as { houseId?: number };
  const result = await subscriptionService.syncSubscriptions(houseId);
  ApiResponse.success(
    res,
    result,
    'Đồng bộ phí quản lý thành công.',
    200,
  );
};

export const payInvoice = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { invoiceId } = param<{ invoiceId: number }>(req);
  const result = await subscriptionPaymentService.payInvoice({
    landlordId: auth.userId,
    invoiceId,
    idempotencyKey: idempotencyKeyOf(req),
    ipAddress: req.ip ?? '127.0.0.1',
  });
  ApiResponse.success(
    res,
    result,
    'Tạo giao dịch thanh toán phí quản lý thành công.',
    201,
  );
};
