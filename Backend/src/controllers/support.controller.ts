import type { Request, Response } from 'express';
import * as reportService from '../services/report.service';
import * as reviewService from '../services/review.service';
import * as systemService from '../services/system.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { getRequestContext } from '../utils/requestContext';
import type {
  ListActivityLogsQuery,
  ListAdminReportsQuery,
  ListAdminReviewsQuery,
  ModerateReviewInput,
  SystemReportQuery,
  UpdateReportStatusInput,
} from '../validators/support.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) throw appError('UNAUTHENTICATED');
  return req.auth;
};

const param = <T extends Record<string, number>>(req: Request): T =>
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
    'Lay danh sach bao cao thanh cong.',
  );
};

export const getReport = async (req: Request, res: Response): Promise<void> => {
  const { reportId } = param<{ reportId: number }>(req);
  const report = await reportService.getReport(reportId);
  ApiResponse.success(res, { report }, 'Lay thong tin bao cao thanh cong.', 200);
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
  ApiResponse.success(res, { report }, 'Cap nhat trang thai bao cao thanh cong.', 200);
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
    'Lay danh sach danh gia thanh cong.',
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
  ApiResponse.success(res, { review }, 'Cap nhat trang thai danh gia thanh cong.', 200);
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
    'Lay nhat ky hoat dong thanh cong.',
  );
};

export const getSystemReport = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as SystemReportQuery;
  const report = await systemService.getSystemReport(query);
  ApiResponse.success(res, { report }, 'Lay bao cao he thong thanh cong.', 200);
};
