import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = {
  title: "Đặt lại mật khẩu · NhàTrọ",
  description: "Nhập mã xác thực và mật khẩu mới để khôi phục tài khoản NhàTrọ của bạn.",
};

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ identifier?: string | string[] }>;
}) {
  return (
    <Suspense fallback={<ResetPasswordSkeleton />}>
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ResetPasswordContent({
  searchParams,
}: {
  searchParams: Promise<{ identifier?: string | string[] }>;
}) {
  const { identifier } = await searchParams;
  const value = Array.isArray(identifier) ? (identifier[0] ?? "") : (identifier ?? "");

  return <ResetPasswordForm identifier={value} />;
}

function ResetPasswordSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="h-8 w-48 rounded-lg bg-muted" />
      <div className="mt-3 h-4 w-full rounded bg-muted/70" />
      <div className="mt-8 space-y-5">
        <div className="h-16 rounded-xl bg-muted/70" />
        <div className="h-11 rounded-xl bg-muted/70" />
        <div className="h-11 rounded-xl bg-muted/70" />
        <div className="h-11 rounded-xl bg-muted/70" />
        <div className="h-11 rounded-xl bg-muted" />
      </div>
    </div>
  );
}
