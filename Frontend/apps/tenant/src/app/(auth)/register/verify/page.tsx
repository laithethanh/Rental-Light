import type { Metadata } from "next";
import { RegisterVerifyFormGate } from "@/components/auth/register-verify-form-gate";

export const metadata: Metadata = {
  title: "Xác thực đăng ký · Rental Light",
  description: "Nhập mã xác thực để hoàn tất tạo tài khoản người thuê trên Rental Light.",
};

type RegisterVerifySearchParams = Promise<{ next?: string | string[] }>;

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

export default async function RegisterVerifyPage({
  searchParams,
}: {
  searchParams: RegisterVerifySearchParams;
}) {
  const params = await searchParams;

  return <RegisterVerifyFormGate next={first(params.next)} />;
}
