import type { Metadata } from "next";
import { RegisterFormGate } from "@/components/auth/register-form-gate";

export const metadata: Metadata = {
  title: "Đăng ký · NhàTrọ",
  description: "Tạo tài khoản người thuê trên NhàTrọ chỉ trong một phút.",
};

export default function RegisterPage() {
  return <RegisterFormGate />;
}
