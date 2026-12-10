import type { Metadata } from "next";
import { LoginFormGate } from "@/components/auth/login-form-gate";

export const metadata: Metadata = {
  title: "Đăng nhập · NhàTrọ",
  description: "Đăng nhập vào NhàTrọ để quản lý việc thuê trọ của bạn.",
};

export default function LoginPage() {
  return <LoginFormGate />;
}
