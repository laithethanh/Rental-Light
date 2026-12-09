import type { Metadata } from "next";
import { RegisterVerifyForm } from "@/components/auth/register-verify-form";

export const metadata: Metadata = {
  title: "Xác thực đăng ký · NhàTrọ",
  description: "Nhập mã xác thực để hoàn tất tạo tài khoản người thuê trên NhàTrọ.",
};

export default function RegisterVerifyPage() {
  return <RegisterVerifyForm />;
}
