import { z } from 'zod';
import {
  currentPasswordSchema,
  emailSchema,
  otpCodeSchema,
  phoneSchema,
} from './common.validator';

export const updateMeSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Họ tên phải có ít nhất 2 ký tự.')
      .max(255, 'Họ tên không được vượt quá 255 ký tự.')
      .optional(),
    avatar: z
      .union([
        z
          .string()
          .trim()
          .url('Ảnh đại diện phải là URL hợp lệ.')
          .max(255, 'URL ảnh đại diện không được vượt quá 255 ký tự.'),
        z.null(),
      ])
      .optional(),
  })
  .refine((data) => data.fullName !== undefined || data.avatar !== undefined, {
    path: [],
    message: 'Vui lòng cung cấp ít nhất một trường để cập nhật.',
  });

export const contactChangeRequestSchema = z.discriminatedUnion('channel', [
  z.object({
    channel: z.literal('sms'),
    target: phoneSchema,
    currentPassword: currentPasswordSchema,
  }),
  z.object({
    channel: z.literal('email'),
    target: emailSchema,
    currentPassword: currentPasswordSchema,
  }),
]);

export const contactChangeConfirmSchema = z.discriminatedUnion('channel', [
  z.object({
    channel: z.literal('sms'),
    target: phoneSchema,
    otpCode: otpCodeSchema,
  }),
  z.object({
    channel: z.literal('email'),
    target: emailSchema,
    otpCode: otpCodeSchema,
  }),
]);

export const deleteMeSchema = z.object({
  currentPassword: currentPasswordSchema,
});

export const sessionIdParamSchema = z.object({
  sessionId: z.coerce
    .number()
    .int('Mã phiên đăng nhập không hợp lệ.')
    .positive('Mã phiên đăng nhập không hợp lệ.'),
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type ContactChangeRequestInput = z.infer<typeof contactChangeRequestSchema>;
export type ContactChangeConfirmInput = z.infer<typeof contactChangeConfirmSchema>;
export type DeleteMeInput = z.infer<typeof deleteMeSchema>;
