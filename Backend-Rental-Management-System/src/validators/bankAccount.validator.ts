import { z } from 'zod';
import {
  isValidAccountHolder,
  isValidBankAccountNumber,
  normalizeAccountHolder,
  normalizeBankAccountNumber,
} from '../utils/bankAccount';
import { otpCodeSchema } from './common.validator';

const bankNameSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập tên ngân hàng.')
  .max(100, 'Tên ngân hàng không được vượt quá 100 ký tự.');

const bankBinSchema = z
  .string()
  .trim()
  .regex(/^\d{3,10}$/, 'Mã BIN ngân hàng không hợp lệ.')
  .nullable();

const accountNumberSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập số tài khoản.')
  .transform(normalizeBankAccountNumber)
  .refine(isValidBankAccountNumber, 'Số tài khoản phải gồm 6 đến 19 chữ số.');

const accountHolderSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập tên chủ tài khoản.')
  .transform(normalizeAccountHolder)
  .refine(
    isValidAccountHolder,
    'Tên chủ tài khoản chỉ gồm chữ, số, khoảng trắng và các ký tự . \' -.',
  );

const qrCodeMediaIdSchema = z.coerce
  .number()
  .int('Mã tệp không hợp lệ.')
  .positive('Mã tệp không hợp lệ.')
  .nullable();

export const bankAccountIdParamSchema = z.object({
  accountId: z.coerce
    .number()
    .int('Mã tài khoản không hợp lệ.')
    .positive('Mã tài khoản không hợp lệ.'),
});

export const createBankAccountSchema = z.object({
  otpCode: otpCodeSchema,
  bankName: bankNameSchema,
  bankBin: bankBinSchema.optional(),
  accountNumber: accountNumberSchema,
  accountHolder: accountHolderSchema,
  qrCodeMediaId: qrCodeMediaIdSchema.optional(),
  isDefault: z.boolean().optional(),
});

export const updateBankAccountSchema = z
  .object({
    otpCode: otpCodeSchema,
    bankName: bankNameSchema.optional(),
    bankBin: bankBinSchema.optional(),
    accountNumber: accountNumberSchema.optional(),
    accountHolder: accountHolderSchema.optional(),
    qrCodeMediaId: qrCodeMediaIdSchema.optional(),
  })
  .refine(
    (value) =>
      value.bankName !== undefined ||
      value.bankBin !== undefined ||
      value.accountNumber !== undefined ||
      value.accountHolder !== undefined ||
      value.qrCodeMediaId !== undefined,
    {
      message: 'Vui lòng cung cấp ít nhất một trường cần cập nhật.',
    },
  );

export const bankAccountReauthSchema = z.object({
  otpCode: otpCodeSchema,
});

export type CreateBankAccountInput = z.infer<typeof createBankAccountSchema>;
export type UpdateBankAccountInput = z.infer<typeof updateBankAccountSchema>;
export type BankAccountReauthInput = z.infer<typeof bankAccountReauthSchema>;
