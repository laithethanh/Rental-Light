"use client";

import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface RouteErrorProps {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
  title?: string;
  description?: string;
  className?: string;
}

function digestOf(error: unknown): string | null {
  if (
    error instanceof Error &&
    "digest" in error &&
    typeof (error as { digest?: unknown }).digest === "string"
  ) {
    return (error as { digest: string }).digest;
  }

  return null;
}

export function RouteError({
  error,
  retry,
  reset,
  title = "Đã có lỗi",
  description = "Đã xảy ra lỗi, vui lòng thử lại. Nếu lỗi tiếp diễn, hãy liên hệ hỗ trợ.",
  className,
}: RouteErrorProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const recover = retry ?? reset;
  const digest = digestOf(error);

  return (
    <div
      role="alert"
      className={cn(
        "mx-auto flex w-full max-w-lg flex-col items-center rounded-2xl border border-border bg-surface-raised px-6 py-12 text-center shadow-card",
        className,
      )}
    >
      <div className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-status-red-bg text-status-red-fg">
        <AlertTriangle className="size-6" aria-hidden />
      </div>

      <h1 className="text-h2 font-bold text-foreground">{title}</h1>
      <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>
      {digest !== null && (
        <p className="mt-2 text-xs text-muted-foreground">Mã lỗi: {digest}</p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
        {recover !== undefined && (
          <Button type="button" onClick={() => recover()}>
            <RotateCcw className="size-4" aria-hidden />
            Thử lại
          </Button>
        )}
        <Button variant="outline" nativeButton={false} render={<Link href="/" />}>
          <Home className="size-4" aria-hidden />
          Về trang chủ
        </Button>
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        Cần giúp đỡ?{" "}
        <Link
          href="/lien-he"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Liên hệ hỗ trợ
        </Link>
      </p>
    </div>
  );
}
