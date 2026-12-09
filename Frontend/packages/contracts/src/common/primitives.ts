import { z } from "zod";
import {
  OTP_CODE_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  isValidEmail,
  isValidIdentifier,
  isValidPhone,
} from "./validation";

// Mirror of Backend/src/validators/common.validator.ts — update both together.

export const phoneSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập số điện thoại.")
  .refine(isValidPhone, "Số điện thoại không hợp lệ.");

export const emailSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập email.")
  .max(100, "Email không được vượt quá 100 ký tự.")
  .refine(isValidEmail, "Email không hợp lệ.");

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN_LENGTH, `Mật khẩu phải có ít nhất ${PASSWORD_MIN_LENGTH} ký tự.`)
  .max(PASSWORD_MAX_LENGTH, `Mật khẩu không được vượt quá ${PASSWORD_MAX_LENGTH} ký tự.`);

export const otpCodeSchema = z
  .string()
  .regex(
    new RegExp(`^\\d{${OTP_CODE_LENGTH}}$`),
    `Mã OTP phải gồm đúng ${OTP_CODE_LENGTH} chữ số.`,
  );

export const identifierSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập số điện thoại hoặc email.")
  .refine(isValidIdentifier, "Số điện thoại hoặc email không hợp lệ.");
