import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = {
  title: "Quên mật khẩu · Rental Light",
  description: "Đặt lại mật khẩu tài khoản Rental Light của bạn.",
};

type ForgotPasswordSearchParams = Promise<{ next?: string | string[] }>;

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: ForgotPasswordSearchParams;
}) {
  const params = await searchParams;

  return <ForgotPasswordForm next={first(params.next)} />;
}
