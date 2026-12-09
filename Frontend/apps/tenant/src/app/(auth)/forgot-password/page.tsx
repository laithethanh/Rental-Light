import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Quên mật khẩu · NhàTrọ",
  description: "Đặt lại mật khẩu tài khoản NhàTrọ của bạn.",
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}
