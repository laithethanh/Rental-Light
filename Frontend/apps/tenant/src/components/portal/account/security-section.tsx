"use client";

import {
  KeyRound,
  LogOut,
  Monitor,
  Smartphone,
  Trash2,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";
import type { SessionInfo } from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { Alert } from "@/components/feedback/alert";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { formatDate, formatRelativeTime } from "@/lib/format";
import { getActionErrorMessage } from "@/lib/errors";
import { useMySessions } from "./queries";
import { useLogoutAll, useRevokeSession } from "./mutations";

function isMobile(ua: string | null): boolean {
  return ua !== null && /android|iphone|ipad|ipod|mobile/i.test(ua);
}

function describeDevice(ua: string | null): { os: string; browser: string } {
  if (ua === null || ua === "") {
    return { os: "Thiết bị không xác định", browser: "" };
  }

  const value = ua.toLowerCase();
  const os = value.includes("windows")
    ? "Windows"
    : value.includes("android")
      ? "Android"
      : value.includes("iphone") || value.includes("ipad") || value.includes("ipod")
        ? "iOS"
        : value.includes("mac os")
          ? "macOS"
          : value.includes("linux")
            ? "Linux"
            : "Thiết bị khác";

  const browser = value.includes("edg/")
    ? "Edge"
    : value.includes("chrome")
      ? "Chrome"
      : value.includes("firefox")
        ? "Firefox"
        : value.includes("safari")
          ? "Safari"
          : "";

  return { os, browser };
}

function describeRevokeDescription(ua: string | null): string {
  const { os, browser } = describeDevice(ua);
  const knownOs = os !== "Thiết bị không xác định" && os !== "Thiết bị khác";

  if (!knownOs && browser === "") {
    return "Phiên đăng nhập này sẽ bị đăng xuất khỏi tài khoản của bạn.";
  }

  const label = browser !== "" && knownOs ? `${browser} · ${os}` : browser || os;

  return `Phiên trên ${label} sẽ bị đăng xuất khỏi tài khoản của bạn.`;
}

interface SecuritySectionProps {
  onRequestDelete: () => void;
  onRequestChangePassword: () => void;
}

export function SecuritySection({
  onRequestDelete,
  onRequestChangePassword,
}: SecuritySectionProps) {
  const sessions = useMySessions();
  const revoke = useRevokeSession();
  const logoutAll = useLogoutAll();
  const { logout } = useSession();
  const { toast } = useToast();
  const [target, setTarget] = useState<SessionInfo | null>(null);
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);

  const handleLogoutAll = async () => {
    try {
      await logoutAll.mutateAsync();
      toast({
        title: "Đã đăng xuất khỏi tất cả thiết bị",
        variant: "success",
      });
      setLogoutAllOpen(false);
      await logout();
    } catch (error) {
      toast({
        title: "Không thể đăng xuất tất cả thiết bị",
        description: getActionErrorMessage(
          error,
          "Không thể đăng xuất tất cả thiết bị",
          "phiên đăng nhập",
        ),
        variant: "error",
      });
    }
  };

  const handleRevoke = async () => {
    if (target === null) {
      return;
    }

    try {
      await revoke.mutateAsync(target.id);
      toast({ title: "Đã thu hồi phiên đăng nhập", variant: "success" });
      setTarget(null);
    } catch (error) {
      toast({
        title: "Không thu hồi được phiên",
        description: getActionErrorMessage(
          error,
          "Không thể thu hồi phiên đăng nhập",
          "phiên đăng nhập",
        ),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-3">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
            <KeyRound className="size-4" aria-hidden />
            Mật khẩu
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Đặt lại mật khẩu qua mã xác thực gửi tới số điện thoại của bạn.
          </p>
        </div>
        <Button
          variant="outline"
          size="lg"
          className="h-9"
          onClick={onRequestChangePassword}
        >
          Đổi mật khẩu
        </Button>
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-foreground">
            Phiên đăng nhập
          </h3>
          {sessions.isFetching && !sessions.isPending && (
            <RefreshCw className="size-3.5 animate-spin text-muted-foreground" aria-hidden />
          )}
        </div>

        {sessions.isPending ? (
          <div className="space-y-2" aria-hidden>
            {Array.from({ length: 2 }).map((_, index) => (
              <div
                key={index}
                className="h-16 animate-pulse rounded-xl border border-border bg-muted/60"
              />
            ))}
          </div>
        ) : sessions.isError ? (
          <Alert variant="destructive" title="Không tải được phiên đăng nhập">
            <p>{getApiErrorMessage(sessions.error)}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                void sessions.refetch();
              }}
            >
              Thử lại
            </Button>
          </Alert>
        ) : (
          <ul className="space-y-2">
            {(sessions.data?.sessions ?? []).map((session) => {
              const mobile = isMobile(session.userAgent);
              const Icon = mobile ? Smartphone : Monitor;
              const device = describeDevice(session.userAgent);

              return (
                <li
                  key={session.id}
                  className="flex items-center gap-3 rounded-xl border border-border px-3.5 py-3"
                >
                  <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
                      {device.browser !== "" ? (
                        <>
                          {device.browser}
                          <span className="text-xs font-normal text-muted-foreground">
                            · {device.os}
                          </span>
                        </>
                      ) : (
                        device.os
                      )}
                      {session.isCurrent && (
                        <span className="rounded-full bg-status-green-bg px-2 py-0.5 text-[11px] font-semibold text-status-green-fg">
                          Phiên hiện tại
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      Đăng nhập {formatDate(session.createdAt)}
                      {session.lastUsedAt !== null
                        ? ` · hoạt động ${formatRelativeTime(session.lastUsedAt)}`
                        : ""}
                      {session.ipAddress !== null && ` · ${session.ipAddress}`}
                    </p>
                  </div>

                  {!session.isCurrent && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 text-destructive hover:bg-destructive/10 hover:text-destructive"
                      disabled={revoke.isPending}
                      onClick={() => setTarget(session)}
                    >
                      Thu hồi
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {!sessions.isPending && !sessions.isError && (
          <Button
            variant="outline"
            size="lg"
            className="mt-2 h-9 w-full"
            onClick={() => setLogoutAllOpen(true)}
          >
            <LogOut className="size-4" aria-hidden />
            Đăng xuất khỏi tất cả thiết bị
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-3">
        <div>
          <p className="text-sm font-semibold text-destructive">Xoá tài khoản</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Tài khoản và dữ liệu cá nhân sẽ bị xoá vĩnh viễn, không thể khôi phục.
          </p>
        </div>
        <Button
          variant="destructive"
          size="lg"
          className="h-9"
          onClick={onRequestDelete}
        >
          <Trash2 className="size-4" aria-hidden />
          Xoá tài khoản
        </Button>
      </div>

      <ConfirmDialog
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) {
            setTarget(null);
          }
        }}
        title="Thu hồi phiên đăng nhập?"
        description={
          target !== null
            ? describeRevokeDescription(target.userAgent)
            : undefined
        }
        confirmLabel="Thu hồi"
        destructive
        loading={revoke.isPending}
        onConfirm={() => {
          void handleRevoke();
        }}
      />

      <ConfirmDialog
        open={logoutAllOpen}
        onOpenChange={(open) => {
          if (!open && !logoutAll.isPending) {
            setLogoutAllOpen(false);
          }
        }}
        title="Đăng xuất khỏi tất cả thiết bị?"
        description="Tất cả phiên đăng nhập trên mọi thiết bị, kể cả thiết bị này, sẽ bị thu hồi. Bạn sẽ cần đăng nhập lại."
        confirmLabel="Đăng xuất tất cả"
        cancelLabel="Huỷ"
        destructive
        loading={logoutAll.isPending}
        onConfirm={() => {
          void handleLogoutAll();
        }}
      />
    </div>
  );
}
