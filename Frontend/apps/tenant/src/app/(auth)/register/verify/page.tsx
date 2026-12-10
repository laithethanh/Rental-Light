import type { Metadata } from "next";
import { RegisterVerifyFormGate } from "@/components/auth/register-verify-form-gate";

export const metadata: Metadata = {
  title: "Xác thực đăng ký · NhàTrọ",
  description: "Nhập mã xác thực để hoàn tất tạo tài khoản người thuê trên NhàTrọ.",
};

export default function RegisterVerifyPage() {
  return <RegisterVerifyFormGate />;
}
