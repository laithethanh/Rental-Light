import { z } from 'zod';
import {
  MAINTENANCE_COST_BEARERS,
  MAINTENANCE_PRIORITIES,
  MAINTENANCE_STATUSES,
} from '../models';
import { MONEY_REGEX } from '../utils/money';

const positiveId = z.coerce.number().int().positive();
const moneyString = z.string().trim().regex(MONEY_REGEX, 'Số tiền không hợp lệ.');

export const maintenanceRequestParamSchema = z.object({ requestId: positiveId });
export const maintenanceHouseParamSchema = z.object({ houseId: positiveId });

export const createMaintenanceRequestSchema = z.object({
  contractId: positiveId,
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().max(5000).nullable().optional(),
  priority: z.enum(MAINTENANCE_PRIORITIES).default('low'),
  imageMediaIds: z.array(positiveId).max(10).optional(),
});

export type CreateMaintenanceRequestInput = z.infer<
  typeof createMaintenanceRequestSchema
>;

export const assignMaintenanceRequestSchema = z.object({
  assignedTo: positiveId,
});

export type AssignMaintenanceRequestInput = z.infer<
  typeof assignMaintenanceRequestSchema
>;

export const updateMaintenanceStatusSchema = z
  .object({
    status: z.enum(['processing', 'fixed', 'rejected']),
    rejectReason: z.string().trim().max(500).nullable().optional(),
    estimatedCost: moneyString.nullable().optional(),
    actualCost: moneyString.nullable().optional(),
    costBearer: z.enum(MAINTENANCE_COST_BEARERS).optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.status === 'rejected' &&
      (value.rejectReason === undefined ||
        value.rejectReason === null ||
        value.rejectReason.length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectReason'],
        message: 'Vui lòng nhập lý do từ chối.',
      });
    }
  });

export type UpdateMaintenanceStatusInput = z.infer<
  typeof updateMaintenanceStatusSchema
>;

export const createMaintenanceCommentSchema = z.object({
  message: z.string().trim().min(1).max(2000),
});

export type CreateMaintenanceCommentInput = z.infer<
  typeof createMaintenanceCommentSchema
>;

export const addMaintenanceImagesSchema = z.object({
  imageMediaIds: z.array(positiveId).min(1).max(10),
});

export type AddMaintenanceImagesInput = z.infer<
  typeof addMaintenanceImagesSchema
>;

export const chargeMaintenanceToTenantSchema = z.object({
  amount: moneyString.optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export type ChargeMaintenanceToTenantInput = z.infer<
  typeof chargeMaintenanceToTenantSchema
>;

export const listMyMaintenanceRequestsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(MAINTENANCE_STATUSES).optional(),
  priority: z.enum(MAINTENANCE_PRIORITIES).optional(),
});

export type ListMyMaintenanceRequestsQuery = z.infer<
  typeof listMyMaintenanceRequestsQuerySchema
>;

export const listHouseMaintenanceRequestsQuerySchema =
  listMyMaintenanceRequestsQuerySchema;

export type ListHouseMaintenanceRequestsQuery = z.infer<
  typeof listHouseMaintenanceRequestsQuerySchema
>;
