import { z } from 'zod';
import { MONEY_REGEX } from '../utils/money';

const positiveId = z.coerce.number().int().positive();
const money = z
  .string()
  .trim()
  .regex(MONEY_REGEX, 'Số tiền phải là số không âm, tối đa 2 chữ số thập phân.');
const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const optionalDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có định dạng YYYY-MM-DD.')
  .nullable()
  .optional();

export const contractSettlementParamSchema = z.object({ contractId: positiveId });
export const settlementParamSchema = z.object({ settlementId: positiveId });

const settlementFields = {
  finalBillId: positiveId.nullable().optional(),
  damageDeduction: money.optional(),
  otherDeduction: money.optional(),
  debtDueDate: optionalDate,
  note: optionalText(2000),
};

export const createSettlementSchema = z.object(settlementFields);
export const updateSettlementSchema = z.object(settlementFields);

export type CreateSettlementInput = z.infer<typeof createSettlementSchema>;
export type UpdateSettlementInput = z.infer<typeof updateSettlementSchema>;
