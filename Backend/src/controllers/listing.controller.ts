import type { Request, Response } from 'express';
import * as listingService from '../services/listing.service';
import * as subscriptionPaymentService from '../services/subscriptionPayment.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { getRequestContext } from '../utils/requestContext';
import type {
  CreateListingInput,
  ListAdminListingsQuery,
  ListAdminOrdersQuery,
  ListMyListingsQuery,
  PublicListingSearchQuery,
  SimilarListingsQuery,
  UpdateBoostPriceInput,
  UpdateListingInput,
  UpdateListingPackageInput,
} from '../validators/listing.validator';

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

export const createListing = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const listing = await listingService.createListing(auth.userId, req.body as CreateListingInput);
  ApiResponse.success(res, { listing }, 'Tạo tin đăng thành công.', 201);
};

export const updateListing = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  const listing = await listingService.updateListing(
    auth.userId,
    listingId,
    req.body as UpdateListingInput,
  );
  ApiResponse.success(res, { listing }, 'Cập nhật tin đăng thành công.', 200);
};

export const getListing = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  const listing = await listingService.getListingForViewer(auth.userId, listingId);
  ApiResponse.success(res, { listing }, 'Lấy thông tin tin đăng thành công.', 200);
};

export const listMyListings = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as ListMyListingsQuery;
  const result = await listingService.listMyListings(auth.userId, query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.pagination.total,
    'Lấy danh sách tin đăng thành công.',
  );
};

export const deleteListing = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  await listingService.deleteListing(auth.userId, listingId);
  res.status(204).end();
};

export const setListingVisibility = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  const body = req.body as { hidden: boolean };
  const listing = await listingService.setListingVisibility(
    auth.userId,
    listingId,
    body.hidden,
    getRequestContext(req),
  );
  ApiResponse.success(
    res,
    { listing },
    body.hidden ? 'Đã ẩn tin đăng.' : 'Đã hiển thị lại tin đăng.',
    200,
  );
};

export const addFavorite = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  await listingService.addFavorite(auth.userId, listingId);
  ApiResponse.success(res, null, 'Đã lưu tin đăng.', 200);
};

export const removeFavorite = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  await listingService.removeFavorite(auth.userId, listingId);
  ApiResponse.success(res, null, 'Đã bỏ lưu tin đăng.', 200);
};

export const listFavorites = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await listingService.listFavoriteListings(auth.userId);
  ApiResponse.success(res, result, 'Lấy danh sách tin đăng đã lưu thành công.', 200);
};

export const listSources = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await listingService.listListingSources(auth.userId);
  ApiResponse.success(res, result, 'Lấy nguồn tin đăng thành công.', 200);
};

export const createOrder = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  const { packageId, type } = req.body as {
    packageId: number;
    type?: 'new' | 'renew' | 'boost';
  };
  const result = await listingService.createListingOrder({
    userId: auth.userId,
    listingId,
    packageId,
    type,
    idempotencyKey: idempotencyKeyOf(req),
    ipAddress: req.ip ?? '127.0.0.1',
    clientApp: req.get('x-client-app'),
  });
  ApiResponse.success(res, result, 'Tạo đơn thanh toán thành công.', 201);
};

export const submitListing = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  const listing = await listingService.submitListing(auth.userId, listingId);
  ApiResponse.success(res, { listing }, 'Đã gửi duyệt tin đăng.', 200);
};

export const listPackages = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as Pick<PublicListingSearchQuery, 'category'>;
  const result = await listingService.listPackages(query.category);
  ApiResponse.success(res, result, 'Lấy bảng giá tin đăng thành công.', 200);
};

export const searchPublicListings = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as PublicListingSearchQuery;
  const result = await listingService.searchPublicListings(query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.pagination.total,
    'Lấy danh sách tin đăng thành công.',
  );
};

export const getPublicListing = async (req: Request, res: Response): Promise<void> => {
  const { slug } = param<{ slug: string }>(req);
  const result = await listingService.getPublicListingDetail(slug, req.auth?.userId);
  ApiResponse.success(res, result, 'Lấy thông tin tin đăng thành công.', 200);
};

export const listSimilarListings = async (req: Request, res: Response): Promise<void> => {
  const { slug } = param<{ slug: string }>(req);
  const query = req.validatedQuery as SimilarListingsQuery;
  const result = await listingService.getSimilarPublicListings(slug, query.page, query.limit);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.pagination.total,
    'Lấy danh sách tin tương tự thành công.',
  );
};

export const listAdminListings = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminListingsQuery;
  const result = await listingService.listAdminListings(query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.pagination.total,
    'Lấy danh sách tin đăng thành công.',
  );
};

export const approveListing = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  const listing = await listingService.approveListing(
    auth.userId,
    listingId,
    getRequestContext(req),
  );
  ApiResponse.success(res, { listing }, 'Đã duyệt tin đăng.', 200);
};

export const rejectListing = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  const { reason } = req.body as { reason: string };
  const listing = await listingService.rejectListing(
    auth.userId,
    listingId,
    reason,
    getRequestContext(req),
  );
  ApiResponse.success(res, { listing }, 'Đã từ chối tin đăng.', 200);
};

export const updatePackage = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { packageId } = param<{ packageId: number }>(req);
  const pkg = await listingService.updatePackage(
    auth.userId,
    packageId,
    req.body as UpdateListingPackageInput,
    getRequestContext(req),
  );
  ApiResponse.success(res, { package: pkg }, 'Cập nhật gói đăng tin thành công.', 200);
};

export const listAllPackages = async (_req: Request, res: Response): Promise<void> => {
  const packages = await listingService.listAllPackages();
  ApiResponse.success(res, { packages }, 'Lấy danh sách gói đăng tin thành công.', 200);
};

export const listAdminOrders = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminOrdersQuery;
  const result = await listingService.listAdminOrders(query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.pagination.total,
    'Lấy danh sách đơn đăng tin thành công.',
  );
};

export const adminHideListing = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  const { reason } = req.body as { reason?: string };
  const listing = await listingService.adminHideListing(
    auth.userId,
    listingId,
    reason,
    getRequestContext(req),
  );
  ApiResponse.success(res, { listing }, 'Đã ẩn tin đăng.', 200);
};

export const adminRestoreListing = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { listingId } = param<{ listingId: number }>(req);
  const listing = await listingService.adminRestoreListing(
    auth.userId,
    listingId,
    getRequestContext(req),
  );
  ApiResponse.success(res, { listing }, 'Đã hiển thị lại tin đăng.', 200);
};

export const listBoostPrices = async (_req: Request, res: Response): Promise<void> => {
  const prices = await listingService.listAllBoostPrices();
  ApiResponse.success(res, { prices }, 'Lấy bảng giá đẩy tin thành công.', 200);
};

export const updateBoostPrice = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { packageId } = param<{ packageId: number }>(req);
  const price = await listingService.updateBoostPrice(
    auth.userId,
    packageId,
    req.body as UpdateBoostPriceInput,
    getRequestContext(req),
  );
  ApiResponse.success(res, { price }, 'Cập nhật giá đẩy tin thành công.', 200);
};

export const vnpayIpn = async (req: Request, res: Response): Promise<void> => {
  const hasBody =
    req.method === 'POST' &&
    typeof req.body === 'object' &&
    req.body !== null &&
    Object.keys(req.body as Record<string, unknown>).length > 0;
  const payload = (hasBody ? req.body : req.query) as Record<string, unknown>;
  const txnRef = typeof payload.vnp_TxnRef === 'string' ? payload.vnp_TxnRef : '';
  const result = txnRef.startsWith('SUB')
    ? await subscriptionPaymentService.handleVnpayIpn(payload)
    : await listingService.handleVnpayIpn(payload);
  res.status(200).json(result);
};

export const vnpayReturn = async (req: Request, res: Response): Promise<void> => {
  const query = req.query as Record<string, unknown>;
  const txnRef = typeof query.vnp_TxnRef === 'string' ? query.vnp_TxnRef : '';
  const ipAddress = req.ip ?? '127.0.0.1';
  const result = txnRef.startsWith('SUB')
    ? await subscriptionPaymentService.handleVnpayReturn(query, ipAddress)
    : await listingService.handleVnpayReturn(query, ipAddress);
  ApiResponse.success(res, result, 'Đã xử lý kết quả thanh toán.', 200);
};
