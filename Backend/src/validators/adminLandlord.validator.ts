import { z } from 'zod';
import { LANDLORD_KYC_STATUSES } from '../models';

export const landlordUserIdParamSchema = z.object({
  userId: z.coerce
    .number()
    .int('Mã người dùng không hợp lệ.')
    .positive('Mã người dùng không hợp lệ.'),
});

export const listLandlordApplicationsQuerySchema = z.object({
  page: z.coerce.number().int('Trang không hợp lệ.').min(1).default(1),
  limit: z.coerce
    .number()
    .int('Số lượng không hợp lệ.')
    .min(1)
    .max(100)
    .default(20),
  kycStatus: z.enum(LANDLORD_KYC_STATUSES).optional(),
  search: z.string().trim().max(100, 'Từ khóa tìm kiếm quá dài.').optional(),
});

export const rejectLandlordApplicationSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập lý do từ chối.')
    .max(500, 'Lý do không được vượt quá 500 ký tự.'),
});

export const suspendLandlordSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập lý do đình chỉ.')
    .max(500, 'Lý do không được vượt quá 500 ký tự.'),
});

export const updateCommissionSchema = z.object({
  commissionPercent: z
    .union([z.null(), z.number(), z.string().trim()])
    .transform((value, context) => {
      if (value === null) {
        return null;
      }

      const numeric = typeof value === 'number' ? value : Number(value);

      if (!Number.isFinite(numeric) || numeric < 0 || numeric > 100) {
        context.addIssue({
          code: 'custom',
          message: 'Tỷ lệ hoa hồng phải từ 0 đến 100.',
        });
        return z.NEVER;
      }

      return numeric.toFixed(2);
    }),
});

export type ListLandlordApplicationsQueryInput = z.infer<
  typeof listLandlordApplicationsQuerySchema
>;
export type RejectLandlordApplicationInput = z.infer<
  typeof rejectLandlordApplicationSchema
>;
export type SuspendLandlordInput = z.infer<typeof suspendLandlordSchema>;
export type UpdateCommissionInput = z.infer<typeof updateCommissionSchema>;
