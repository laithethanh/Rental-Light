import { Button, ErrorBoundary, Sheet } from "@repo/ui";
import { LogoutConfirmDialog, useSession } from "@repo/ui/vite";
import { ExternalLink, LogOut, ShieldAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { cn } from "../lib/cn";
import { HouseProvider } from "../lib/house-context";
import {
  clearHouseReReviewNotice,
  isHouseWorkspacePath,
  useHouseReReviewNotice,
} from "../lib/house-review-notice";
import { ConsoleTopbar } from "./layout/console-topbar";
import { SidebarContent } from "./layout/sidebar-content";

const LANDLORD_ROLES = ["landlord"];
const SIDEBAR_COLLAPSED_KEY = "landlord-sidebar-collapsed";
const SIDEBAR_EASE = "ease-[cubic-bezier(0.16,1,0.3,1)]";

function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

const TENANT_APP_URL = (
  import.meta.env.VITE_TENANT_URL ?? "http://localhost:3000"
).replace(/\/+$/, "");

const ADMIN_APP_URL = (
  import.meta.env.VITE_ADMIN_URL ?? "http://localhost:5173"
).replace(/\/+$/, "");

function SessionLoadingScreen() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <div
        role="status"
        className="flex flex-col items-center gap-3 text-muted-foreground"
      >
        <div className="size-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
        <p className="text-sm">Đang kiểm tra phiên đăng nhập...</p>
      </div>
    </div>
  );
}

export function LandlordLayout() {
  const session = useSession();
  const location = useLocation();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    readSidebarCollapsed,
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        SIDEBAR_COLLAPSED_KEY,
        sidebarCollapsed ? "1" : "0",
      );
    } catch {
      // Ignore storage errors (e.g. private mode) — collapse still works.
    }
  }, [sidebarCollapsed]);

  const noticeHouseId = useHouseReReviewNotice();

  useEffect(() => {
    if (noticeHouseId === null) return;
    if (!isHouseWorkspacePath(location.pathname, noticeHouseId)) {
      clearHouseReReviewNotice();
    }
  }, [location.pathname, noticeHouseId]);

  if (session.status === "loading") {
    return <SessionLoadingScreen />;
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
        <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
          <div className="surface-panel w-full max-w-md p-6 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive">
              <ShieldAlert className="size-6" strokeWidth={1.9} aria-hidden />
            </span>
            <h1 className="mt-3 text-lg font-semibold text-foreground">
              Tài khoản quản trị
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Tài khoản {session.user?.fullName ?? ""} chỉ được phép sử dụng cổng
              quản trị. Vui lòng mở cổng quản trị hoặc đăng xuất khỏi tài khoản
              này.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <Button
                fullWidth
                leftIcon={<ExternalLink className="size-4" aria-hidden />}
                onClick={() => {
                  window.open(ADMIN_APP_URL, "_blank", "noopener,noreferrer");
                }}
              >
                Mở cổng quản trị
              </Button>
              <Button
                fullWidth
                variant="outline"
                leftIcon={<LogOut className="size-4" aria-hidden />}
                onClick={() => setConfirmLogout(true)}
              >
                Đăng xuất
              </Button>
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
        <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
          <div className="surface-panel w-full max-w-md p-6 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive">
              <ShieldAlert className="size-6" strokeWidth={1.9} aria-hidden />
            </span>
            <h1 className="mt-3 text-lg font-semibold text-foreground">
              Không có quyền truy cập
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Tài khoản {session.user?.fullName ?? ""} chưa có vai trò chủ trọ
              hoặc quản lý nhà.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <a
                href={`${TENANT_APP_URL}/login`}
                className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                <ExternalLink className="size-4" aria-hidden />
                Mở cổng người thuê
              </a>
              <Button
                fullWidth
                variant="outline"
                leftIcon={<LogOut className="size-4" aria-hidden />}
                onClick={() => setConfirmLogout(true)}
              >
                Đăng xuất
              </Button>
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

  return (
    <HouseProvider>
      <div className="min-h-[100dvh] bg-background">
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-40 hidden flex-col overflow-hidden border-r border-sidebar-border transition-[width] duration-300 motion-reduce:transition-none lg:flex",
            SIDEBAR_EASE,
            sidebarCollapsed
              ? "w-[var(--sidebar-width-collapsed)]"
              : "w-[var(--sidebar-width)]",
          )}
        >
          <SidebarContent collapsed={sidebarCollapsed} />
        </aside>

        <Sheet
          open={mobileNavOpen}
          onOpenChange={setMobileNavOpen}
          side="left"
          width="sm"
          hideHeader
          ariaLabel="Điều hướng"
          className="border-sidebar-border bg-sidebar text-sidebar-foreground"
          bodyClassName="p-0"
        >
          <SidebarContent
            onNavigate={() => setMobileNavOpen(false)}
            onClose={() => setMobileNavOpen(false)}
          />
        </Sheet>

        <div
          className={cn(
            "flex min-h-[100dvh] flex-col transition-[padding-left] duration-300 motion-reduce:transition-none",
            SIDEBAR_EASE,
            sidebarCollapsed
              ? "lg:pl-[var(--sidebar-width-collapsed)]"
              : "lg:pl-[var(--sidebar-width)]",
          )}
        >
          <ConsoleTopbar
            onOpenMenu={() => setMobileNavOpen(true)}
            onLogoutRequest={() => setConfirmLogout(true)}
            sidebarCollapsed={sidebarCollapsed}
            onToggleSidebar={() => setSidebarCollapsed((value) => !value)}
          />

          <main className="mx-auto w-full max-w-[var(--content-max)] flex-1 px-3 py-4 sm:px-5 sm:py-6 lg:px-8">
            <ErrorBoundary key={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </main>
        </div>

        <LogoutConfirmDialog
          open={confirmLogout}
          onOpenChange={setConfirmLogout}
        />
      </div>
    </HouseProvider>
  );
}
