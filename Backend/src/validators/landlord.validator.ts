import { z } from 'zod';

const taxCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{10}(\d{3})?$/, 'Mã số thuế phải gồm 10 hoặc 13 chữ số.')
  .nullable();

const displayNameSchema = z
  .string()
  .trim()
  .min(2, 'Tên hiển thị phải có ít nhất 2 ký tự.')
  .max(255, 'Tên hiển thị không được vượt quá 255 ký tự.');

export const submitLandlordApplicationSchema = z.object({
  displayName: displayNameSchema.optional(),
  taxCode: taxCodeSchema.optional(),
});

export const updateLandlordProfileSchema = z
  .object({
    displayName: displayNameSchema.optional(),
    taxCode: taxCodeSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Vui lòng cung cấp ít nhất một trường cần cập nhật.',
  });

export type SubmitLandlordApplicationInput = z.infer<
  typeof submitLandlordApplicationSchema
>;
export type UpdateLandlordProfileInput = z.infer<typeof updateLandlordProfileSchema>;
