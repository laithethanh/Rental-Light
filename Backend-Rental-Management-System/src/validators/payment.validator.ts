import { z } from 'zod';
import {
  PAYMENT_COLLECTION_MODES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
} from '../models';
import { MONEY_REGEX } from '../utils/money';

const positiveId = z.coerce.number().int().positive();
const cursor = z.string().trim().min(1).max(512);

const money = z
  .string()
  .trim()
  .regex(MONEY_REGEX, 'Số tiền phải là số dương, tối đa 2 chữ số thập phân.')
  .refine((value) => !/^0+(\.0{1,2})?$/.test(value), 'Số tiền phải lớn hơn 0.');

export const paymentIdParamSchema = z.object({ paymentId: positiveId });
export const housePaymentParamSchema = z.object({ houseId: positiveId });

export const createPaymentSchema = z
  .object({
    depositId: positiveId.optional(),
    billId: positiveId.optional(),
    collectionMode: z.enum(PAYMENT_COLLECTION_MODES),
    method: z.enum(PAYMENT_METHODS),
    amount: money,
    proofImageMediaId: positiveId.optional(),
    transferContent: z.string().trim().max(255).optional(),
  })
  .superRefine((value, ctx) => {
    const targets = [value.depositId, value.billId].filter(
      (target) => target !== undefined,
    );

    if (targets.length !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['depositId'],
        message: 'Giao dịch chỉ được thanh toán cho một đối tượng.',
      });
    }
  });

export const createCashPaymentSchema = z
  .object({
    depositId: positiveId.optional(),
    billId: positiveId.optional(),
  })
  .superRefine((value, ctx) => {
    const targets = [value.depositId, value.billId].filter(
      (target) => target !== undefined,
    );

    if (targets.length !== 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['depositId'],
        message: 'Giao dịch chỉ được thanh toán cho một đối tượng.',
      });
    }
  });

export const rejectPaymentSchema = z.object({
  rejectReason: z.string().trim().min(1).max(500),
});

export const paymentListQueryBase = {
  cursor: cursor.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(PAYMENT_STATUSES).optional(),
};

export const listMyPaymentsQuerySchema = z.object(paymentListQueryBase);
export const listHousePaymentsQuerySchema = z.object(paymentListQueryBase);

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type CreateCashPaymentInput = z.infer<typeof createCashPaymentSchema>;
export type RejectPaymentInput = z.infer<typeof rejectPaymentSchema>;
