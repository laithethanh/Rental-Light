import { z } from 'zod';
import { DEPOSIT_STATUSES, TRANSFER_METHODS } from '../models';
import { MONEY_REGEX } from '../utils/money';

const positiveId = z.coerce.number().int().positive();
const cursor = z.string().trim().min(1).max(512);

const money = z
  .string()
  .trim()
  .regex(MONEY_REGEX, 'Số tiền phải là số dương, tối đa 2 chữ số thập phân.')
  .refine((value) => !/^0+(\.0{1,2})?$/.test(value), 'Số tiền phải lớn hơn 0.');

export const roomDepositParamSchema = z.object({ roomId: positiveId });
export const houseDepositParamSchema = z.object({ houseId: positiveId });
export const depositIdParamSchema = z.object({ depositId: positiveId });
export const refundTransferIdParamSchema = z.object({ transferId: positiveId });

export const createRoomDepositSchema = z
  .object({
    rentalRequestId: positiveId.nullable().optional(),
  })
  .default({});

export const createHouseDepositSchema = z.object({
  roomId: positiveId,
  phone: z.string().trim().min(9).max(20),
  rentalRequestId: positiveId.nullable().optional(),
});

const depositListQueryBase = {
  cursor: cursor.optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  status: z.enum(DEPOSIT_STATUSES).optional(),
};

export const listMyDepositsQuerySchema = z.object(depositListQueryBase);
export const listHouseDepositsQuerySchema = z.object(depositListQueryBase);

export const forfeitDepositSchema = z.object({
  forfeitedAmount: money,
  refundReason: z.string().trim().min(1).max(500),
});

export const createRefundTransferSchema = z.object({
  amount: money,
  transferMethod: z.enum(TRANSFER_METHODS).default('bank_transfer'),
  transferCode: z.string().trim().min(1).max(100).optional(),
  receiverAccount: z.string().trim().max(100).optional(),
  note: z.string().trim().max(255).optional(),
});

export const updateRefundTransferSchema = z
  .object({
    status: z.enum(['success', 'failed']),
    confirmedAt: z.coerce.date().optional(),
    note: z.string().trim().max(255).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.status === 'success' && value.confirmedAt === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmedAt'],
        message: 'Cần ghi thời điểm xác nhận khi đánh dấu thành công.',
      });
    }
  });

export type CreateRoomDepositInput = z.infer<typeof createRoomDepositSchema>;
export type CreateHouseDepositInput = z.infer<typeof createHouseDepositSchema>;
export type ForfeitDepositInput = z.infer<typeof forfeitDepositSchema>;
export type CreateRefundTransferInput = z.infer<typeof createRefundTransferSchema>;
export type UpdateRefundTransferInput = z.infer<typeof updateRefundTransferSchema>;
