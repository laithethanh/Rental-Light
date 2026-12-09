import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Đăng nhập · NhàTrọ",
  description: "Đăng nhập vào NhàTrọ để quản lý việc thuê trọ của bạn.",
};

export default function LoginPage() {
  return <LoginForm />;
}
