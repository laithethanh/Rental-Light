import { LogoutConfirmDialog, useSession, useTheme } from "@repo/ui/vite";
import {
  Building2,
  ExternalLink,
  LogOut,
  Megaphone,
  Moon,
  ShieldAlert,
  Sun,
} from "lucide-react";
import { useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

const LANDLORD_ROLES = ["landlord_manager", "house_manager"];

const TENANT_APP_URL = (
  import.meta.env.VITE_TENANT_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

const ADMIN_APP_URL = (
  import.meta.env.VITE_ADMIN_URL ?? "http://localhost:5173"
).replace(/\/+$/, "");

export function LandlordLayout() {
  const session = useSession();
  const location = useLocation();
  const { dark, toggle } = useTheme();
  const [confirmLogout, setConfirmLogout] = useState(false);

  if (session.status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3 text-muted-foreground">
          <div className="size-7 animate-spin rounded-full border-2 border-muted border-t-primary" />
          <p className="text-sm">Đang kiểm tra phiên đăng nhập…</p>
        </div>
      </div>
    );
  }

  if (session.status === "guest") {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  const isPlatformAdmin = session.roles.some(
    (role) => role.scopeType === "platform",
  );

  if (isPlatformAdmin) {
    return (
      <>
        <div className="flex min-h-screen items-center justify-center bg-background px-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-card">
            <ShieldAlert className="mx-auto size-10 text-destructive" />
            <h1 className="mt-3 text-lg font-semibold text-foreground">
              Tài khoản quản trị
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Tài khoản {session.user?.fullName ?? ""} chỉ được phép sử dụng cổng
              quản trị. Vui lòng mở cổng quản trị hoặc đăng xuất khỏi tài khoản
              này.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  window.open(ADMIN_APP_URL, "_blank", "noopener,noreferrer");
                }}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover"
              >
                <ExternalLink className="size-4" /> Mở cổng quản trị
              </button>
              <button
                type="button"
                onClick={() => setConfirmLogout(true)}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
              >
                <LogOut className="size-4" /> Đăng xuất
              </button>
            </div>
          </div>
        </div>
        <LogoutConfirmDialog
          open={confirmLogout}
          onOpenChange={setConfirmLogout}
        />
      </>
    );
  }

  const hasLandlordAccess = session.roles.some((role) =>
    LANDLORD_ROLES.includes(role.name),
  );

  if (!hasLandlordAccess) {
    return (
      <>
        <div className="flex min-h-screen items-center justify-center bg-background px-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-card">
            <ShieldAlert className="mx-auto size-10 text-destructive" />
            <h1 className="mt-3 text-lg font-semibold text-foreground">
              Không có quyền truy cập
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Tài khoản {session.user?.fullName ?? ""} chưa có vai trò chủ trọ hoặc
              quản lý nhà.
            </p>
            <button
              type="button"
              onClick={() => setConfirmLogout(true)}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover"
            >
              <LogOut className="size-4" /> Đăng xuất
            </button>
          </div>
        </div>
        <LogoutConfirmDialog
          open={confirmLogout}
          onOpenChange={setConfirmLogout}
        />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex w-full max-w-5xl items-center gap-3 px-4 py-3 md:px-6">
          <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Building2 className="size-5" />
          </span>
          <div className="mr-auto">
            <p className="text-sm font-semibold text-foreground">Trọ Tốt</p>
            <p className="text-xs text-muted-foreground">Cổng chủ trọ</p>
          </div>

          <span className="hidden text-sm text-muted-foreground sm:block">
            {session.user?.fullName}
          </span>
          <a
            href={`${TENANT_APP_URL}/dang-tin`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover"
          >
            <Megaphone className="size-4" />
            <span className="hidden sm:inline">Đăng tin công khai</span>
          </a>
          <button
            type="button"
            onClick={toggle}
            className="rounded-lg border border-border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground"
            aria-label="Đổi giao diện sáng/tối"
          >
            {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            <LogOut className="size-4" /> Đăng xuất
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-6 md:px-6">
        <Outlet />
      </main>

      <LogoutConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
      />
    </div>
  );
}
