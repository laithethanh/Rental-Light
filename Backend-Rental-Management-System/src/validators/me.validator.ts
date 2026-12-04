import { z } from 'zod';
import {
  currentPasswordSchema,
  emailSchema,
  otpCodeSchema,
  phoneSchema,
} from './common.validator';

export const updateMeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Họ tên phải có ít nhất 2 ký tự.')
    .max(255, 'Họ tên không được vượt quá 255 ký tự.'),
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

export const attachAvatarSchema = z.object({
  mediaId: z.coerce
    .number()
    .int('Mã tệp không hợp lệ.')
    .positive('Mã tệp không hợp lệ.'),
});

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
export type AttachAvatarInput = z.infer<typeof attachAvatarSchema>;
export type DeleteMeInput = z.infer<typeof deleteMeSchema>;
