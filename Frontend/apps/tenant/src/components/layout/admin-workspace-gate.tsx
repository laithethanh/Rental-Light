"use client";

import { ExternalLink, LogOut, ShieldAlert } from "lucide-react";
import { useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { ADMIN_APP_URL, hasPlatformAccess } from "@/lib/workspace";

export function AdminWorkspaceGate({ children }: { children: ReactNode }) {
  const { status, user, roles, logout } = useSession();
  const [confirmLogout, setConfirmLogout] = useState(false);

  if (status !== "authenticated" || !hasPlatformAccess(roles)) {
    return <>{children}</>;
  }

  return (
    <>
      <div className="flex min-h-dvh items-center justify-center bg-background px-4">
        <div className="w-full max-w-md rounded-2xl border border-border bg-surface-raised p-6 text-center shadow-card">
          <ShieldAlert className="mx-auto size-10 text-destructive" />
          <h1 className="mt-3 text-h3 font-bold text-foreground">
            Tài khoản quản trị
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Tài khoản {user?.fullName ?? ""} chỉ được phép sử dụng cổng quản trị.
            Vui lòng mở cổng quản trị hoặc đăng xuất khỏi tài khoản này.
          </p>
          <div className="mt-5 flex flex-col gap-2">
            <Button
              type="button"
              onClick={() => {
                window.open(ADMIN_APP_URL, "_blank", "noopener,noreferrer");
              }}
            >
              <ExternalLink /> Mở cổng quản trị
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setConfirmLogout(true)}
            >
              <LogOut /> Đăng xuất
            </Button>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
        title="Đăng xuất"
        description="Bạn có chắc muốn đăng xuất khỏi tài khoản quản trị này?"
        confirmLabel="Đăng xuất"
        destructive
        onConfirm={() => {
          setConfirmLogout(false);
          void logout();
        }}
      />
    </>
  );
}
