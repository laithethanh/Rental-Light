import { useSession } from "@repo/ui/vite";
import { ChevronDown, LogOut, Settings, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";
import { getInitials } from "../../lib/format";
import { useDropdown } from "./use-dropdown";

export interface UserMenuProps {
  onLogoutRequest: () => void;
}

export function UserMenu({ onLogoutRequest }: UserMenuProps) {
  const session = useSession();
  const { open, toggle, close, containerRef } = useDropdown<HTMLDivElement>();
  const user = session.user;
  const initials = getInitials(user?.fullName);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Mở menu tài khoản"
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-1.5 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
          {user?.avatar !== null && user?.avatar !== undefined && user.avatar.trim() !== "" ? (
            <img
              src={user.avatar}
              alt=""
              className="size-full object-cover"
            />
          ) : (
            initials
          )}
        </span>
        <span className="hidden max-w-28 truncate text-sm font-medium text-foreground md:block">
          {user?.fullName ?? "Tài khoản"}
        </span>
        <ChevronDown
          className={cn(
            "hidden size-3.5 shrink-0 text-muted-foreground transition-transform sm:block",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Tài khoản"
          className="absolute top-full right-0 z-50 mt-2 w-64 rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-pop animate-console-scale-in"
        >
          <div className="border-b border-border px-2.5 pt-1.5 pb-2.5">
            <p className="truncate text-sm font-semibold text-foreground">
              {user?.fullName ?? "Chủ trọ"}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {user?.phone ?? user?.email ?? "Chưa cập nhật liên hệ"}
            </p>
            <span className="mt-1.5 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
              Chủ trọ
            </span>
          </div>

          <div className="py-1">
            <Link
              to="/profile"
              role="menuitem"
              onClick={close}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <UserRound className="size-4 text-muted-foreground" strokeWidth={1.9} aria-hidden />
              Hồ sơ cá nhân
            </Link>
            <Link
              to="/settings"
              role="menuitem"
              onClick={close}
              className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Settings className="size-4 text-muted-foreground" strokeWidth={1.9} aria-hidden />
              Cài đặt
            </Link>
          </div>

          <div className="border-t border-border pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close();
                onLogoutRequest();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm font-medium text-destructive transition-colors outline-none hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogOut className="size-4" strokeWidth={1.9} aria-hidden />
              Đăng xuất
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
