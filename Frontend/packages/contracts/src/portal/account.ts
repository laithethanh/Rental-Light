import { z } from "zod";
import {
  emailSchema,
  otpCodeSchema,
  phoneSchema,
} from "../common/primitives";

// Mirror of Backend/src/validators/me.validator.ts — update both together.

const currentPasswordSchema = z
  .string()
  .min(1, "Vui lòng nhập mật khẩu hiện tại.")
  .max(128, "Mật khẩu không được vượt quá 128 ký tự.");

export const updateMeSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Họ tên phải có ít nhất 2 ký tự.")
    .max(255, "Họ tên không được vượt quá 255 ký tự."),
});

export const contactChangeRequestSchema = z.discriminatedUnion("channel", [
  z.object({
    channel: z.literal("sms"),
    target: phoneSchema,
    currentPassword: currentPasswordSchema,
  }),
  z.object({
    channel: z.literal("email"),
    target: emailSchema,
    currentPassword: currentPasswordSchema,
  }),
]);

export const contactChangeConfirmSchema = z.discriminatedUnion("channel", [
  z.object({
    channel: z.literal("sms"),
    target: phoneSchema,
    otpCode: otpCodeSchema,
  }),
  z.object({
    channel: z.literal("email"),
    target: emailSchema,
    otpCode: otpCodeSchema,
  }),
]);

export const deleteMeSchema = z.object({
  currentPassword: currentPasswordSchema,
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type ContactChangeRequestInput = z.infer<typeof contactChangeRequestSchema>;
export type ContactChangeConfirmInput = z.infer<typeof contactChangeConfirmSchema>;
export type DeleteMeInput = z.infer<typeof deleteMeSchema>;
