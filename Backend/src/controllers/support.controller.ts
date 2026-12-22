import type { Request, Response } from 'express';
import * as reportService from '../services/report.service';
import * as reviewService from '../services/review.service';
import * as systemService from '../services/system.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { getRequestContext } from '../utils/requestContext';
import type {
  CreateReportInput,
  CreateReviewInput,
  ListActivityLogsQuery,
  ListAdminReportsQuery,
  ListAdminReviewsQuery,
  ListHouseReviewsQuery,
  ListMyReviewsQuery,
  ListPublicReviewsQuery,
  ModerateReviewInput,
  ReplyReviewInput,
  SystemReportQuery,
  UpdateReportStatusInput,
  UpdateReviewInput,
} from '../validators/support.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) throw appError('UNAUTHENTICATED');
  return req.auth;
};

const param = <T extends Record<string, string | number>>(req: Request): T =>
  req.params as unknown as T;

export const listReports = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminReportsQuery;
  const result = await reportService.listReports(query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách báo cáo thành công.',
  );
};

export const getReport = async (req: Request, res: Response): Promise<void> => {
  const { reportId } = param<{ reportId: number }>(req);
  const report = await reportService.getReport(reportId);
  ApiResponse.success(res, { report }, 'Lấy thông tin báo cáo thành công.', 200);
};

export const updateReportStatus = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { reportId } = param<{ reportId: number }>(req);
  const report = await reportService.updateReportStatus(
    auth.userId,
    reportId,
    req.body as UpdateReportStatusInput,
    getRequestContext(req),
  );
  ApiResponse.success(res, { report }, 'Cập nhật trạng thái báo cáo thành công.', 200);
};

export const listReviews = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminReviewsQuery;
  const result = await reviewService.listReviews(query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách đánh giá thành công.',
  );
};

export const moderateReview = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { reviewId } = param<{ reviewId: number }>(req);
  const review = await reviewService.moderateReview(
    auth.userId,
    reviewId,
    req.body as ModerateReviewInput,
    getRequestContext(req),
  );
  ApiResponse.success(res, { review }, 'Cập nhật trạng thái đánh giá thành công.', 200);
};

export const listActivityLogs = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListActivityLogsQuery;
  const result = await systemService.listActivityLogs(query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy nhật ký hoạt động thành công.',
  );
};

export const getSystemReport = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as SystemReportQuery;
  const report = await systemService.getSystemReport(query);
  ApiResponse.success(res, { report }, 'Lấy báo cáo hệ thống thành công.', 200);
};

export const createReview = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const review = await reviewService.createReview(auth.userId, req.body as CreateReviewInput);
  ApiResponse.success(res, { review }, 'Tạo đánh giá thành công.', 201);
};

export const listMyReviews = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const query = req.validatedQuery as ListMyReviewsQuery;
  const result = await reviewService.listMyReviews(auth.userId, query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách đánh giá của tôi thành công.',
  );
};

export const updateReview = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { reviewId } = param<{ reviewId: number }>(req);
  const review = await reviewService.updateReview(
    auth.userId,
    reviewId,
    req.body as UpdateReviewInput,
  );
  ApiResponse.success(res, { review }, 'Cập nhật đánh giá thành công.', 200);
};

export const replyReview = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { reviewId } = param<{ reviewId: number }>(req);
  const review = await reviewService.replyReview(auth.userId, reviewId, req.body as ReplyReviewInput);
  ApiResponse.success(res, { review }, 'Phản hồi đánh giá thành công.', 201);
};

export const listHouseReviews = async (req: Request, res: Response): Promise<void> => {
  const { houseId } = param<{ houseId: number }>(req);
  const query = req.validatedQuery as ListHouseReviewsQuery;
  const result = await reviewService.listHouseReviews(houseId, query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách đánh giá của nhà thành công.',
    { summary: result.summary },
  );
};

export const listPublicListingReviews = async (req: Request, res: Response): Promise<void> => {
  const { slug } = param<{ slug: string }>(req);
  const query = req.validatedQuery as ListPublicReviewsQuery;
  const result = await reviewService.listPublicListingReviews(slug, query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách đánh giá tin đăng thành công.',
    { summary: result.summary },
  );
};

export const listPublicHouseReviews = async (req: Request, res: Response): Promise<void> => {
  const { houseId } = param<{ houseId: number }>(req);
  const query = req.validatedQuery as ListPublicReviewsQuery;
  const result = await reviewService.listPublicHouseReviews(houseId, query);
  ApiResponse.paginated(
    res,
    result.items,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách đánh giá nhà thành công.',
    { summary: result.summary },
  );
};

export const createReport = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const report = await reportService.createReport(auth.userId, req.body as CreateReportInput);
  ApiResponse.success(res, { report }, 'Gửi báo cáo thành công.', 201);
};
