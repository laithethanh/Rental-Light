"use client";

import { Menu } from "@base-ui/react/menu";
import {
  Bell,
  Building2,
  ChevronDown,
  ClipboardList,
  Heart,
  LogOut,
  Settings,
  UserRound,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { useSession } from "@/hooks/use-session";
import { LANDLORD_APP_URL, hasLandlordAccess } from "@/lib/workspace";
import { cn } from "@/lib/utils";

const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

const itemClass =
  "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-foreground outline-none transition-colors data-[highlighted]:bg-muted";

export function UserMenu({ className }: { className?: string }) {
  const { user, roles, logout } = useSession();
  const router = useRouter();
  const [confirmLogout, setConfirmLogout] = useState(false);

  if (user === null) {
    return null;
  }

  const isLandlord = hasLandlordAccess(roles);

  return (
    <Menu.Root>
      <Menu.Trigger
        aria-label="Mở menu tài khoản"
        className={cn(
          "inline-flex items-center gap-2 rounded-full border border-border bg-card py-1 pl-1 pr-2.5 text-sm font-medium text-foreground shadow-card transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className,
        )}
      >
        <span className="inline-flex size-7 items-center justify-center rounded-full bg-secondary text-xs font-bold text-secondary-foreground">
          {initialsOf(user.fullName)}
        </span>
        <span className="hidden max-w-32 truncate sm:inline">{user.fullName}</span>
        <ChevronDown className="size-3.5 opacity-70" aria-hidden />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" className="z-dropdown">
          <Menu.Popup className="min-w-56 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-pop outline-none">
            <div className="px-2.5 py-2">
              <p className="truncate text-sm font-semibold">{user.fullName}</p>
              <p className="truncate text-xs text-muted-foreground">{user.phone}</p>
            </div>
            <div className="my-1 h-px bg-border" />
            {isLandlord && (
              <Menu.Item
                className={itemClass}
                onClick={() => {
                  window.open(LANDLORD_APP_URL, "_blank", "noopener,noreferrer");
                }}
              >
                <Building2 className="size-4" aria-hidden />
                Cổng chủ trọ
              </Menu.Item>
            )}
            <Menu.Item
              className={itemClass}
              onClick={() => router.push("/tai-khoan")}
            >
              <UserRound className="size-4" aria-hidden />
              Tài khoản
            </Menu.Item>
            <Menu.Item
              className={itemClass}
              onClick={() => router.push("/tai-khoan/tin-dang")}
            >
              <ClipboardList className="size-4" aria-hidden />
              Tin của tôi
            </Menu.Item>
            <Menu.Item
              className={itemClass}
              onClick={() => router.push("/tai-khoan/yeu-thich")}
            >
              <Heart className="size-4" aria-hidden />
              Phòng đã lưu
            </Menu.Item>
            <Menu.Item
              className={itemClass}
              onClick={() => router.push("/tai-khoan/thong-bao")}
            >
              <Bell className="size-4" aria-hidden />
              Thông báo
            </Menu.Item>
            <Menu.Item
              className={itemClass}
              onClick={() => router.push("/tai-khoan/cai-dat")}
            >
              <Settings className="size-4" aria-hidden />
              Cài đặt
            </Menu.Item>
            <div className="my-1 h-px bg-border" />
            <Menu.Item
              className={itemClass}
              onClick={() => setConfirmLogout(true)}
            >
              <LogOut className="size-4" aria-hidden />
              Đăng xuất
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
      <ConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
        title="Đăng xuất"
        description="Bạn có chắc muốn đăng xuất khỏi tài khoản?"
        confirmLabel="Đăng xuất"
        destructive
        onConfirm={() => {
          setConfirmLogout(false);
          void logout();
        }}
      />
    </Menu.Root>
  );
}
