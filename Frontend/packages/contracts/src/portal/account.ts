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

export const contactVerifyRequestSchema = z
  .discriminatedUnion("channel", [
    z.object({
      channel: z.literal("sms"),
      target: phoneSchema.optional(),
      currentPassword: currentPasswordSchema.optional(),
    }),
    z.object({
      channel: z.literal("email"),
      target: emailSchema.optional(),
      currentPassword: currentPasswordSchema.optional(),
    }),
  ])
  .superRefine((value, context) => {
    if (value.target !== undefined && value.currentPassword === undefined) {
      context.addIssue({
        code: "custom",
        path: ["currentPassword"],
        message: "Vui lòng nhập mật khẩu hiện tại để thay đổi thông tin liên hệ.",
      });
    }
  });

export const contactVerifyConfirmSchema = z.discriminatedUnion("channel", [
  z.object({
    channel: z.literal("sms"),
    target: phoneSchema.optional(),
    otpCode: otpCodeSchema,
  }),
  z.object({
    channel: z.literal("email"),
    target: emailSchema.optional(),
    otpCode: otpCodeSchema,
  }),
]);

export const deleteMeSchema = z.object({
  currentPassword: currentPasswordSchema,
});

export type UpdateMeInput = z.infer<typeof updateMeSchema>;
export type ContactChangeRequestInput = z.infer<typeof contactChangeRequestSchema>;
export type ContactChangeConfirmInput = z.infer<typeof contactChangeConfirmSchema>;
export type ContactVerifyRequestInput = z.infer<typeof contactVerifyRequestSchema>;
export type ContactVerifyConfirmInput = z.infer<typeof contactVerifyConfirmSchema>;
export type DeleteMeInput = z.infer<typeof deleteMeSchema>;
