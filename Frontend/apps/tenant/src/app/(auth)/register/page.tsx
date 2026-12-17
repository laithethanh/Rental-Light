import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { RegisterFormGate } from "@/components/auth/register-form-gate";

export const metadata: Metadata = {
  title: "Đăng ký · Rental Light",
  description: "Tạo tài khoản người thuê trên Rental Light chỉ trong một phút.",
};

type RegisterSearchParams = Promise<{ next?: string | string[] }>;

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

async function RegisterContent({
  searchParams,
}: {
  searchParams: RegisterSearchParams;
}) {
  const params = await searchParams;

  return <RegisterFormGate next={first(params.next)} />;
}

export default function RegisterPage({
  searchParams,
}: {
  searchParams: RegisterSearchParams;
}) {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <RegisterContent searchParams={searchParams} />
    </Suspense>
  );
}
