import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFormSkeleton } from "@/components/auth/auth-form-skeleton";
import { LoginFormGate } from "@/components/auth/login-form-gate";

export const metadata: Metadata = {
  title: "Đăng nhập · NhàTrọ",
  description: "Đăng nhập vào NhàTrọ để quản lý việc thuê trọ của bạn.",
};

type LoginSearchParams = Promise<{
  next?: string | string[];
  registered?: string | string[];
}>;

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

async function LoginContent({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  const params = await searchParams;

  return (
    <LoginFormGate
      next={first(params.next)}
      registered={first(params.registered) === "1"}
    />
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: LoginSearchParams;
}) {
  return (
    <Suspense fallback={<AuthFormSkeleton />}>
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}
