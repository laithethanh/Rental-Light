import { z } from 'zod';
import { LANDLORD_PAYOUT_STATUSES, PAYMENT_REFUND_STATUSES } from '../models';

const positiveId = z.coerce.number().int().positive();
const pageQuery = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const noteSchema = z
  .string()
  .trim()
  .max(500, 'Ghi chú tối đa 500 ký tự.')
  .optional();

export const paymentRefundIdParamSchema = z.object({ refundId: positiveId });
export const payoutIdParamSchema = z.object({ payoutId: positiveId });
export const payoutRecoveryIdParamSchema = z.object({ recoveryId: positiveId });
export const payoutLandlordParamSchema = z.object({ userId: positiveId });

export const createPaymentRefundSchema = z.object({
  paymentId: positiveId,
  reason: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập lý do hoàn tiền.')
    .max(500, 'Lý do tối đa 500 ký tự.'),
  note: noteSchema,
});

export const updatePaymentRefundStatusSchema = z.object({
  status: z.enum(PAYMENT_REFUND_STATUSES).refine(
    (status) => ['processing', 'success', 'failed', 'canceled'].includes(status),
    { message: 'Trạng thái hoàn tiền không hợp lệ.' },
  ),
  note: noteSchema,
});

export const listPaymentRefundsQuerySchema = z.object({
  ...pageQuery,
  status: z.enum(PAYMENT_REFUND_STATUSES).optional(),
  paymentId: positiveId.optional(),
  landlordId: positiveId.optional(),
});

export const createLandlordPayoutSchema = z.object({
  note: noteSchema,
});

export const updateLandlordPayoutStatusSchema = z.object({
  status: z.enum(LANDLORD_PAYOUT_STATUSES),
  note: noteSchema,
});

export const listLandlordPayoutsQuerySchema = z.object({
  ...pageQuery,
  status: z.enum(LANDLORD_PAYOUT_STATUSES).optional(),
  landlordId: positiveId.optional(),
});

export const listMyPayoutsQuerySchema = z.object({
  ...pageQuery,
  status: z.enum(LANDLORD_PAYOUT_STATUSES).optional(),
});

export const updatePayoutRecoveryStatusSchema = z.object({
  status: z.enum(['recovered', 'failed', 'canceled']),
  note: noteSchema,
});

export const listPayoutRecoveriesQuerySchema = z.object({
  ...pageQuery,
  status: z.enum(['pending', 'recovered', 'failed', 'canceled']).optional(),
  landlordId: positiveId.optional(),
  payoutId: positiveId.optional(),
});

export const listMyPayoutRecoveriesQuerySchema = z.object({
  ...pageQuery,
  status: z.enum(['pending', 'recovered', 'failed', 'canceled']).optional(),
  payoutId: positiveId.optional(),
});

export type CreatePaymentRefundInput = z.infer<typeof createPaymentRefundSchema>;
export type UpdatePaymentRefundStatusInput = z.infer<
  typeof updatePaymentRefundStatusSchema
>;
export type ListPaymentRefundsQuery = z.infer<typeof listPaymentRefundsQuerySchema>;
export type CreateLandlordPayoutInput = z.infer<typeof createLandlordPayoutSchema>;
export type UpdateLandlordPayoutStatusInput = z.infer<
  typeof updateLandlordPayoutStatusSchema
>;
export type ListLandlordPayoutsQuery = z.infer<typeof listLandlordPayoutsQuerySchema>;
export type ListMyPayoutsQuery = z.infer<typeof listMyPayoutsQuerySchema>;
export type UpdatePayoutRecoveryStatusInput = z.infer<
  typeof updatePayoutRecoveryStatusSchema
>;
export type ListPayoutRecoveriesQuery = z.infer<
  typeof listPayoutRecoveriesQuerySchema
>;
export type ListMyPayoutRecoveriesQuery = z.infer<
  typeof listMyPayoutRecoveriesQuerySchema
>;
