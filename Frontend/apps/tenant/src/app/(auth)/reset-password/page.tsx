import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordFormGate } from "@/components/auth/reset-password-form-gate";

export const metadata: Metadata = {
  title: "Đặt lại mật khẩu · Rental Light",
  description: "Nhập mã xác thực và mật khẩu mới để khôi phục tài khoản Rental Light của bạn.",
};

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{
    identifier?: string | string[];
    expiresIn?: string | string[];
    resendAfter?: string | string[];
    sentAt?: string | string[];
    next?: string | string[];
  }>;
}) {
  return (
    <Suspense fallback={<ResetPasswordSkeleton />}>
      <ResetPasswordContent searchParams={searchParams} />
    </Suspense>
  );
}

const readParam = (value: string | string[] | undefined): string =>
  Array.isArray(value) ? (value[0] ?? "") : (value ?? "");

const readSeconds = (value: string | string[] | undefined, fallback: number): number => {
  const parsed = Number.parseInt(readParam(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const readTimestamp = (value: string | string[] | undefined): number | undefined => {
  const parsed = Number.parseInt(readParam(value), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
};

async function ResetPasswordContent({
  searchParams,
}: {
  searchParams: Promise<{
    identifier?: string | string[];
    expiresIn?: string | string[];
    resendAfter?: string | string[];
    sentAt?: string | string[];
    next?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const identifier = readParam(params.identifier);

  return (
    <ResetPasswordFormGate
      identifier={identifier}
      expiresIn={readSeconds(params.expiresIn, 300)}
      resendAfter={readSeconds(params.resendAfter, 60)}
      sentAt={readTimestamp(params.sentAt)}
      next={readParam(params.next) || undefined}
    />
  );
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
