import { z } from 'zod';
import {
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
  REVIEW_STATUSES,
} from '../models';

const positiveId = z.coerce.number().int().positive();
const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

export const reportIdParamSchema = z.object({ reportId: positiveId });
export const reviewIdParamSchema = z.object({ reviewId: positiveId });

export const listAdminReportsQuerySchema = z.object({
  ...pageQuery,
  status: z.enum(REPORT_STATUSES).optional(),
  targetType: z.enum(REPORT_TARGET_TYPES).optional(),
  reason: z.enum(REPORT_REASONS).optional(),
  search: z.string().trim().max(100).optional(),
});

export const updateReportStatusSchema = z.object({
  status: z.enum(['reviewing', 'resolved', 'dismissed']),
  note: z.string().trim().max(500).optional(),
});

export const listAdminReviewsQuerySchema = z.object({
  ...pageQuery,
  status: z.enum(REVIEW_STATUSES).optional(),
  houseId: positiveId.optional(),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  search: z.string().trim().max(100).optional(),
});

export const moderateReviewSchema = z.object({
  status: z.enum(REVIEW_STATUSES),
});

export const listActivityLogsQuerySchema = z.object({
  ...pageQuery,
  userId: positiveId.optional(),
  actionType: z.string().trim().max(50).optional(),
  entityType: z.string().trim().max(50).optional(),
  entityId: positiveId.optional(),
  search: z.string().trim().max(100).optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
}).superRefine((value, context) => {
  if (value.from !== undefined && value.to !== undefined && value.from > value.to) {
    context.addIssue({
      code: 'custom',
      path: ['from'],
      message: 'Thời gian bắt đầu phải nhỏ hơn hoặc bằng thời gian kết thúc.',
    });
  }
});

export const systemReportQuerySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
}).superRefine((value, context) => {
  if (value.from !== undefined && value.to !== undefined && value.from > value.to) {
    context.addIssue({
      code: 'custom',
      path: ['from'],
      message: 'Thời gian bắt đầu phải nhỏ hơn hoặc bằng thời gian kết thúc.',
    });
  }
});

export type ListAdminReportsQuery = z.infer<typeof listAdminReportsQuerySchema>;
export type UpdateReportStatusInput = z.infer<typeof updateReportStatusSchema>;
export type ListAdminReviewsQuery = z.infer<typeof listAdminReviewsQuerySchema>;
export type ModerateReviewInput = z.infer<typeof moderateReviewSchema>;
export type ListActivityLogsQuery = z.infer<typeof listActivityLogsQuerySchema>;
export type SystemReportQuery = z.infer<typeof systemReportQuerySchema>;
