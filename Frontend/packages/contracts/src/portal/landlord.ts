import { z } from "zod";
import { otpCodeSchema } from "../common/primitives";

// Mirror of Backend/src/validators/{landlord,identity,bankAccount}.validator.ts
// — update both together.

const TODAY = () => new Date().toISOString().slice(0, 10);

const isValidCalendarDate = (value: string): boolean => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
};

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "Tên hiển thị phải có ít nhất 2 ký tự.")
  .max(255, "Tên hiển thị không được vượt quá 255 ký tự.");

export const taxCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{10}(\d{3})?$/, "Mã số thuế phải gồm 10 hoặc 13 chữ số.");

export const submitLandlordApplicationSchema = z.object({
  displayName: displayNameSchema.optional(),
  taxCode: taxCodeSchema.nullable().optional(),
});

export const updateLandlordProfileSchema = z
  .object({
    displayName: displayNameSchema.optional(),
    taxCode: taxCodeSchema.nullable().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Vui lòng cung cấp ít nhất một trường cần cập nhật.",
  });

export const normalizeIdCardNumber = (value: string): string =>
  value.replace(/\D/g, "");

export const idCardNumberSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập số CCCD.")
  .refine(
    (value) => /^\d{9}$|^\d{12}$/.test(normalizeIdCardNumber(value)),
    "Số CCCD phải gồm 9 hoặc 12 chữ số.",
  );

export const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày phải có dạng YYYY-MM-DD.")
  .refine(isValidCalendarDate, "Ngày không hợp lệ.")
  .refine((value) => value <= TODAY(), "Ngày không được ở tương lai.");

export const mediaIdSchema = z.coerce
  .number()
  .int("Mã tệp không hợp lệ.")
  .positive("Mã tệp không hợp lệ.");

export const upsertIdentitySchema = z.object({
  idCardNumber: idCardNumberSchema,
  idCardIssuedDate: dateOnlySchema.nullable().optional(),
  idCardIssuedPlace: z
    .string()
    .trim()
    .max(255, "Nơi cấp không được vượt quá 255 ký tự.")
    .nullable()
    .optional(),
  dateOfBirth: dateOnlySchema.nullable().optional(),
  gender: z.enum(["male", "female", "other"]).nullable().optional(),
  hometown: z
    .string()
    .trim()
    .max(255, "Quê quán không được vượt quá 255 ký tự.")
    .nullable()
    .optional(),
  permanentAddress: z
    .string()
    .trim()
    .max(500, "Địa chỉ thường trú không được vượt quá 500 ký tự.")
    .nullable()
    .optional(),
  idCardFrontMediaId: mediaIdSchema,
  idCardBackMediaId: mediaIdSchema,
});

export type UpsertIdentityFormInput = z.input<typeof upsertIdentitySchema>;

export const normalizeBankAccountNumber = (value: string): string =>
  value.replace(/\D/g, "");

export const bankAccountNumberSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập số tài khoản.")
  .refine(
    (value) => /^\d{6,19}$/.test(normalizeBankAccountNumber(value)),
    "Số tài khoản phải gồm 6 đến 19 chữ số.",
  );

export const normalizeAccountHolder = (value: string): string =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0111/g, "d")
    .replace(/\u0110/g, "D")
    .toUpperCase()
    .replace(/\s+/g, " ")
    .trim();

export const bankAccountHolderSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập tên chủ tài khoản.")
  .refine((value) => {
    const normalized = normalizeAccountHolder(value);
    return (
      normalized.length >= 3 &&
      normalized.length <= 100 &&
      !/[^A-Z0-9 .'-]/.test(normalized)
    );
  }, "Tên chủ tài khoản chỉ gồm chữ, số, khoảng trắng và các ký tự . ' -.");

export const bankNameSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập tên ngân hàng.")
  .max(100, "Tên ngân hàng không được vượt quá 100 ký tự.");

export const bankBinSchema = z
  .string()
  .trim()
  .regex(/^\d{3,10}$/, "Mã BIN ngân hàng không hợp lệ.");

export const bankQrMediaIdSchema = z.coerce
  .number()
  .int("Mã tệp không hợp lệ.")
  .positive("Mã tệp không hợp lệ.");

export const createBankAccountSchema = z.object({
  otpCode: otpCodeSchema,
  bankName: bankNameSchema,
  bankBin: bankBinSchema.nullable().optional(),
  accountNumber: bankAccountNumberSchema,
  accountHolder: bankAccountHolderSchema,
  qrCodeMediaId: bankQrMediaIdSchema.nullable().optional(),
  isDefault: z.boolean().optional(),
});

export const updateBankAccountSchema = z
  .object({
    otpCode: otpCodeSchema,
    bankName: bankNameSchema.optional(),
    bankBin: bankBinSchema.nullable().optional(),
    accountNumber: bankAccountNumberSchema.optional(),
    accountHolder: bankAccountHolderSchema.optional(),
    qrCodeMediaId: bankQrMediaIdSchema.nullable().optional(),
  })
  .refine(
    (value) =>
      value.bankName !== undefined ||
      value.bankBin !== undefined ||
      value.accountNumber !== undefined ||
      value.accountHolder !== undefined ||
      value.qrCodeMediaId !== undefined,
    { message: "Vui lòng cung cấp ít nhất một trường cần cập nhật." },
  );

export const bankAccountReauthSchema = z.object({
  otpCode: otpCodeSchema,
});

export type SubmitLandlordApplicationInput = z.infer<
  typeof submitLandlordApplicationSchema
>;
export type UpdateLandlordProfileInput = z.infer<
  typeof updateLandlordProfileSchema
>;
export type UpsertIdentityInput = z.infer<typeof upsertIdentitySchema>;
export type CreateBankAccountInput = z.infer<typeof createBankAccountSchema>;
export type UpdateBankAccountInput = z.infer<typeof updateBankAccountSchema>;
