import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Đăng ký · NhàTrọ",
  description: "Tạo tài khoản người thuê trên NhàTrọ chỉ trong một phút.",
};

export default function RegisterPage() {
  return <RegisterForm />;
}
