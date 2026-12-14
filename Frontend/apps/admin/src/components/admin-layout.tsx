import { LogoutConfirmDialog, useSession, useTheme } from "@repo/ui/vite";
import {
  Building2,
  FileText,
  LayoutList,
  LogOut,
  Moon,
  Package,
  Receipt,
  Settings,
  ShieldAlert,
  Sun,
  Wallet,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import {
  Navigate,
  NavLink,
  Outlet,
  useLocation,
  type To,
} from "react-router-dom";
import { cn } from "../lib/cn";

const NAV_ITEMS = [
  { to: "/listings", label: "Tin đăng", icon: LayoutList },
  { to: "/orders", label: "Đơn đăng tin", icon: Receipt },
  { to: "/packages", label: "Gói đăng tin", icon: Package },
  { to: "/subscriptions", label: "Phí quản lý", icon: Wallet },
  {
    to: "/subscription-invoices",
    label: "Hoá đơn quản lý",
    icon: FileText,
  },
  { to: "/settings", label: "Cấu hình", icon: Settings },
] as const;

const TITLES: Record<string, string> = {
  "/listings": "Duyệt tin đăng",
  "/orders": "Đơn đăng tin",
  "/packages": "Gói đăng tin",
  "/subscriptions": "Phí quản lý",
  "/subscription-invoices": "Hoá đơn phí quản lý",
  "/settings": "Cấu hình hệ thống",
};

export function AdminLayout() {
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

  if (!session.hasPlatformAccess) {
    return (
      <>
        <div className="flex min-h-screen items-center justify-center bg-background px-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 text-center shadow-card">
            <ShieldAlert className="mx-auto size-10 text-destructive" />
            <h1 className="mt-3 text-lg font-semibold text-foreground">
              Không có quyền truy cập
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Tài khoản {session.user?.fullName ?? ""} không có vai trò quản trị
              nền tảng. Vui lòng đăng nhập bằng tài khoản admin.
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

  const platformRoles = session.roles.filter(
    (role) => role.scopeType === "platform",
  );
  const pageTitle = TITLES[location.pathname] ?? "Quản trị";

  return (
    <div className="min-h-screen bg-background md:grid md:grid-cols-[260px_1fr]">
      <aside className="hidden bg-sidebar text-sidebar-foreground md:flex md:flex-col">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <span className="grid size-9 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <Building2 className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-white">Trọ Tốt</p>
            <p className="text-xs text-sidebar-foreground">Bảng quản trị</p>
          </div>
        </div>

        <nav className="flex flex-1 flex-col gap-1 px-3 py-3">
          {NAV_ITEMS.map((item) => (
            <AdminNavLink key={item.to} to={item.to} label={item.label}>
              <item.icon className="size-4.5" />
            </AdminNavLink>
          ))}
        </nav>

        <div className="border-t border-sidebar-border px-3 py-3">
          <div className="px-2 py-2">
            <p className="truncate text-sm font-medium text-white">
              {session.user?.fullName}
            </p>
            <p className="truncate text-xs text-sidebar-foreground">
              {platformRoles[0]?.displayName ?? "Quản trị viên"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmLogout(true)}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm transition hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <LogOut className="size-4" /> Đăng xuất
          </button>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-border bg-background/85 px-4 py-3 backdrop-blur md:px-6">
          <div className="md:hidden">
            <span className="grid size-9 place-items-center rounded-lg bg-sidebar text-white">
              <Building2 className="size-5" />
            </span>
          </div>
          <h1 className="flex-1 text-base font-semibold text-foreground">
            {pageTitle}
          </h1>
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
            className="rounded-lg border border-border p-2 text-muted-foreground transition hover:bg-muted hover:text-foreground md:hidden"
            aria-label="Đăng xuất"
          >
            <LogOut className="size-4" />
          </button>
        </header>

        <nav className="flex gap-1 overflow-x-auto border-b border-border px-3 py-2 md:hidden">
          {NAV_ITEMS.map((item) => (
            <AdminNavLink key={item.to} to={item.to} label={item.label} compact>
              <item.icon className="size-4" />
            </AdminNavLink>
          ))}
        </nav>

        <main className="flex-1 px-4 py-5 md:px-6 md:py-6">
          <Outlet />
        </main>
      </div>

      <LogoutConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
      />
    </div>
  );
}

interface AdminNavLinkProps {
  to: To;
  label: string;
  compact?: boolean;
  children: ReactNode;
}

function AdminNavLink({ to, label, compact, children }: AdminNavLinkProps) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2.5 rounded-lg px-3 text-sm font-medium transition",
          compact ? "py-1.5" : "py-2.5",
          isActive
            ? "bg-sidebar-accent text-sidebar-accent-foreground"
            : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
          compact && "whitespace-nowrap",
        )
      }
    >
      {children}
      {label}
    </NavLink>
  );
}
