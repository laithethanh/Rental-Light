import { z } from "zod";
import {
  emailSchema,
  identifierSchema,
  otpCodeSchema,
  passwordSchema,
  phoneSchema,
} from "../common/primitives";
import { PASSWORD_MAX_LENGTH } from "../common/validation";

// Mirror of Backend/src/validators/auth.validator.ts — update both together.

export const loginSchema = z.object({
  identifier: identifierSchema,
  password: z
    .string()
    .min(1, "Vui lòng nhập mật khẩu.")
    .max(
      PASSWORD_MAX_LENGTH,
      `Mật khẩu không được vượt quá ${PASSWORD_MAX_LENGTH} ký tự.`,
    ),
});

export const forgotPasswordSchema = z.object({
  identifier: identifierSchema,
});

export const resetPasswordSchema = z
  .object({
    identifier: identifierSchema,
    otpCode: otpCodeSchema,
    newPassword: passwordSchema,
    confirmNewPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu mới."),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ["confirmNewPassword"],
    message: "Mật khẩu xác nhận không khớp.",
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, "Vui lòng nhập mật khẩu hiện tại.")
      .max(
        PASSWORD_MAX_LENGTH,
        `Mật khẩu không được vượt quá ${PASSWORD_MAX_LENGTH} ký tự.`,
      ),
    newPassword: passwordSchema,
    confirmNewPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu mới."),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ["confirmNewPassword"],
    message: "Mật khẩu xác nhận không khớp.",
  });

export const otpRequestSchema = z.discriminatedUnion("channel", [
  z.object({
    purpose: z.literal("register"),
    channel: z.literal("sms"),
    target: phoneSchema,
  }),
  z.object({
    purpose: z.literal("register"),
    channel: z.literal("email"),
    target: emailSchema,
  }),
]);

export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type OtpRequestInput = z.infer<typeof otpRequestSchema>;
