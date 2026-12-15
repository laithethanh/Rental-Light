import { z } from "zod";
import { emailSchema, passwordSchema, phoneSchema } from "../common/primitives";

// Mirror of Backend/src/validators/auth.validator.ts (registerSchema).
// Tenant and landlord have separate registration flows; both share this payload.
// Admin accounts are provisioned by an admin.

export const accountRegisterSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Họ tên phải có ít nhất 2 ký tự.")
      .max(255, "Họ tên không được vượt quá 255 ký tự."),
    phone: phoneSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, "Vui lòng xác nhận mật khẩu."),
    otpChannel: z.enum(["sms", "email"]),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Mật khẩu xác nhận không khớp.",
  });

export const tenantRegisterSchema = accountRegisterSchema;
export const landlordRegisterSchema = accountRegisterSchema;

export type RegisterInput = z.infer<typeof accountRegisterSchema>;
