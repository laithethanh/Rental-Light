import { z } from 'zod';
import { GENDERS } from '../models';
import { isValidIdCardNumber } from '../utils/identity';
import { normalizeIdCardNumber } from '../utils/identity';

const mediaIdSchema = z.coerce
  .number()
  .int('Mã tệp không hợp lệ.')
  .positive('Mã tệp không hợp lệ.');

const isValidCalendarDate = (value: string): boolean => {
  const parsed = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
};

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Ngày phải có dạng YYYY-MM-DD.')
  .refine(isValidCalendarDate, 'Ngày không hợp lệ.')
  .refine(
    (value) => value <= new Date().toISOString().slice(0, 10),
    'Ngày không được ở tương lai.',
  );

const idCardNumberSchema = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập số CCCD.')
  .transform(normalizeIdCardNumber)
  .refine(isValidIdCardNumber, 'Số CCCD phải gồm 9 hoặc 12 chữ số.');

export const upsertIdentitySchema = z.object({
  idCardNumber: idCardNumberSchema,
  idCardIssuedDate: dateOnlySchema.nullable().optional(),
  idCardIssuedPlace: z
    .string()
    .trim()
    .max(255, 'Nơi cấp không được vượt quá 255 ký tự.')
    .nullable()
    .optional(),
  dateOfBirth: dateOnlySchema.nullable().optional(),
  gender: z.enum(GENDERS).nullable().optional(),
  hometown: z
    .string()
    .trim()
    .max(255, 'Quê quán không được vượt quá 255 ký tự.')
    .nullable()
    .optional(),
  permanentAddress: z
    .string()
    .trim()
    .max(500, 'Địa chỉ thường trú không được vượt quá 500 ký tự.')
    .nullable()
    .optional(),
  idCardFrontMediaId: mediaIdSchema,
  idCardBackMediaId: mediaIdSchema,
});

export type UpsertIdentityInput = z.infer<typeof upsertIdentitySchema>;
