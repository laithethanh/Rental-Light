"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useSession } from "@/hooks/use-session";

export function PortalSkeleton() {
  return (
    <div aria-busy="true" aria-label="Đang tải tài khoản" className="min-h-dvh">
      <div className="border-b border-border bg-surface-raised">
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center px-4 sm:px-6 lg:px-8">
          <div className="h-8 w-28 animate-pulse rounded-lg bg-muted" />
          <div className="ml-auto h-9 w-9 animate-pulse rounded-lg bg-muted" />
        </div>
      </div>
      <div className="mx-auto w-full max-w-[1280px] px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-muted" />
        <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded bg-muted" />
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((index) => (
            <div
              key={index}
              className="h-36 animate-pulse rounded-xl border border-border bg-surface-raised"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function SessionGate({ children }: { children: ReactNode }) {
  const { status } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "guest") {
      const next = encodeURIComponent(pathname);
      router.replace(`/login?next=${next}`);
    }
  }, [status, router, pathname]);

  if (status !== "authenticated") {
    return <PortalSkeleton />;
  }

  return <>{children}</>;
}
