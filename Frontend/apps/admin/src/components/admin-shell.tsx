import {
  Avatar,
  Button,
  ErrorBoundary,
  ErrorState,
  IconButton,
  Sheet,
  Skeleton,
} from "@repo/ui";
import { BrandEmblem } from "@repo/ui/brand";
import { useBrandIdentity } from "@repo/ui/public-settings";
import {
  LogoutConfirmDialog,
  usePermissions,
  useSession,
  useTheme,
} from "@repo/ui/vite";
import { PERMISSION_CODES } from "@repo/types";
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Sun,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Link,
  Navigate,
  NavLink,
  Outlet,
  useLocation,
} from "react-router-dom";
import { cn } from "../lib/cn";
import {
  ADMIN_BASE_LABEL,
  filterNavGroups,
  findNavMatch,
  type AdminNavItem,
} from "../lib/navigation";

interface VisibleNavGroup {
  label: string;
  items: AdminNavItem[];
}

interface SidebarContentProps {
  groups: readonly VisibleNavGroup[];
  userName: string;
  userAvatar?: string | null;
  roleLabel: string;
  onNavigate?: () => void;
  onLogout: () => void;
  onClose?: () => void;
}

function SidebarContent({
  groups,
  userName,
  userAvatar,
  roleLabel,
  onNavigate,
  onLogout,
  onClose,
}: SidebarContentProps) {
  const { appName, lead, accent, logoUrl } = useBrandIdentity();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2.5 border-b border-sidebar-border px-4 py-4">
        <BrandEmblem logoUrl={logoUrl} className="size-9 shrink-0" />
        <div className="min-w-0 flex-1">
          <p
            className="text-base font-bold tracking-tight text-sidebar-accent-foreground"
            aria-label={appName}
          >
            {lead !== "" && `${lead} `}
            <span className="text-sidebar-primary">{accent}</span>
          </p>
          <p className="truncate text-[11px] text-sidebar-foreground">
            Trung tâm điều hành nền tảng
          </p>
        </div>
        {onClose !== undefined ? (
          <IconButton
            label="Đóng menu điều hướng"
            size="sm"
            icon={<X strokeWidth={1.9} aria-hidden />}
            onClick={onClose}
            className="shrink-0 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          />
        ) : null}
      </div>

      <nav
        aria-label="Điều hướng quản trị"
        className="min-h-0 flex-1 space-y-4 overflow-y-auto px-3 py-2"
      >
        {groups.map((group) => (
          <div key={group.label}>
            <p className="px-3 pb-1.5 text-[10px] font-semibold tracking-[0.14em] text-sidebar-foreground/65 uppercase">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      "group relative flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-admin-accent/70",
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <span
                          aria-hidden
                          className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-[var(--sidebar-active-bar)]"
                        />
                      ) : null}
                      <item.icon
                        className="size-4.5 shrink-0"
                        strokeWidth={1.8}
                        aria-hidden
                      />
                      <span className="truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-sidebar-border px-3 py-3">
        <div className="flex items-center gap-2.5 px-1 py-2">
          <Avatar
            src={userAvatar}
            name={userName}
            size="sm"
            className="ring-2 ring-sidebar-border"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-sidebar-accent-foreground">
              {userName}
            </p>
            <p className="truncate text-[11px] text-sidebar-foreground">
              {roleLabel}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-foreground transition-colors outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-admin-accent/70"
        >
          <LogOut className="size-4" strokeWidth={1.8} aria-hidden />
          Đăng xuất
        </button>
      </div>
    </div>
  );
}

function SessionLoadingSplash() {
  const { appName, lead, accent, logoUrl } = useBrandIdentity();

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4"
    >
      <div className="flex items-center gap-2.5" aria-label={appName}>
        <BrandEmblem logoUrl={logoUrl} className="size-10 shrink-0" />
        <span className="text-lg font-semibold tracking-tight text-foreground">
          {lead !== "" && `${lead} `}
          <span className="text-admin-accent-strong">{accent}</span>
        </span>
      </div>
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden />
        Đang kiểm tra phiên đăng nhập…
      </div>
    </div>
  );
}

function ShellSkeleton() {
  return (
    <div className="min-h-screen bg-background md:grid md:grid-cols-[264px_1fr]">
      <aside className="hidden h-screen flex-col gap-5 border-r border-sidebar-border bg-sidebar p-4 md:flex">
        <div className="flex items-center gap-3">
          <Skeleton className="size-9 bg-sidebar-foreground/15" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-3.5 w-28 bg-sidebar-foreground/15" />
            <Skeleton className="h-2.5 w-36 bg-sidebar-foreground/15" />
          </div>
        </div>
        <div className="space-y-2.5">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton
              key={index}
              className="h-9 w-full bg-sidebar-foreground/15"
            />
          ))}
        </div>
      </aside>
      <div className="flex min-h-screen flex-col">
        <div className="flex h-16 items-center gap-3 border-b border-border px-4 md:px-6">
          <Skeleton className="h-5 w-40" />
          <div className="ml-auto flex items-center gap-2">
            <Skeleton className="size-9" rounded="lg" />
            <Skeleton className="size-9" rounded="full" />
          </div>
        </div>
        <div className="mx-auto w-full max-w-[1440px] flex-1 space-y-4 px-4 py-6 md:px-6">
          <Skeleton className="h-7 w-56" />
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-24 w-full" rounded="lg" />
            ))}
          </div>
          <Skeleton className="h-80 w-full" rounded="lg" />
        </div>
      </div>
    </div>
  );
}

interface BlockedScreenProps {
  title: string;
  description?: ReactNode;
}

function BlockedScreen({ title, description }: BlockedScreenProps) {
  const [confirmLogout, setConfirmLogout] = useState(false);
  const { appName, lead, accent, logoUrl } = useBrandIdentity();

  return (
    <>
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-lg">
          <div
            className="mb-5 flex items-center justify-center gap-2.5"
            aria-label={appName}
          >
            <BrandEmblem logoUrl={logoUrl} className="size-10" />
            <span className="text-base font-semibold text-foreground">
              {lead !== "" && `${lead} `}
              <span className="text-admin-accent-strong">{accent}</span>
            </span>
          </div>
          <div
            role="alert"
            className="rounded-2xl border border-border bg-card p-6 text-center shadow-card sm:p-8"
          >
            <h1 className="text-lg font-semibold text-foreground">{title}</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-muted-foreground">
              {description ??
                "Tài khoản của bạn không được phép truy cập khu vực quản trị."}
            </p>
            <Button
              className="mt-5"
              onClick={() => setConfirmLogout(true)}
              leftIcon={<LogOut aria-hidden />}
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

interface PermissionsErrorScreenProps {
  error: unknown;
  onRetry: () => void;
}

function PermissionsErrorScreen({
  error,
  onRetry,
}: PermissionsErrorScreenProps) {
  const [confirmLogout, setConfirmLogout] = useState(false);

  return (
    <>
      <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-lg space-y-3">
          <ErrorState
            title="Không thể tải quyền truy cập"
            error={error}
            onRetry={onRetry}
          />
          <div className="flex justify-center">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setConfirmLogout(true)}
              leftIcon={<LogOut aria-hidden />}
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

export function AdminShell() {
  const session = useSession();
  const permissions = usePermissions();
  const location = useLocation();
  const { dark, toggle } = useTheme();
  const locationKey = `${location.pathname}${location.search}${location.hash}`;
  const [mobileOpenAt, setMobileOpenAt] = useState<string | null>(null);
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const mobileOpen = mobileOpenAt === locationKey;
  const menuOpen = menuOpenAt === locationKey;
  const setMobileOpen = (open: boolean) => {
    setMobileOpenAt(open ? locationKey : null);
  };
  const setMenuOpen = (open: boolean) => {
    setMenuOpenAt(open ? locationKey : null);
  };
  const [confirmLogout, setConfirmLogout] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        menuRef.current !== null &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setMenuOpenAt(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpenAt(null);
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const visibleGroups = filterNavGroups(permissions.has);

  if (session.status === "loading") {
    return <SessionLoadingSplash />;
  }

  if (session.status === "guest") {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (!session.hasPlatformAccess) {
    return (
      <BlockedScreen
        title="Không có quyền truy cập"
        description={`Tài khoản ${session.user?.fullName ?? ""} không có vai trò quản trị nền tảng. Vui lòng đăng nhập bằng tài khoản quản trị viên.`}
      />
    );
  }

  if (permissions.isLoading) {
    return <ShellSkeleton />;
  }

  if (permissions.isError) {
    return (
      <PermissionsErrorScreen
        error={permissions.error}
        onRetry={permissions.refetch}
      />
    );
  }

  const userName = session.user?.fullName ?? "Quản trị viên";
  const userAvatar = session.user?.avatar ?? null;
  const roleLabel =
    session.roles.find((role) => role.scopeType === "platform")?.displayName ??
    "Quản trị viên";

  if (visibleGroups.length === 0) {
    return (
      <BlockedScreen
        title="Chưa được phân quyền"
        description={`Tài khoản ${userName} chưa được gán quyền truy cập chức năng nào trong hệ thống quản trị. Vui lòng liên hệ quản trị viên để được cấp quyền.`}
      />
    );
  }

  const navMatch = findNavMatch(location.pathname);
  const isRoot = navMatch?.item.to === "/";
  const pageTitle = navMatch?.item.label ?? "Không tìm thấy trang";
  const canGoDashboard = permissions.has(
    PERMISSION_CODES.SYSTEM_REPORT_VIEW,
  );
  const themeLabel = dark
    ? "Chuyển sang giao diện sáng"
    : "Chuyển sang giao diện tối";

  return (
    <>
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground focus:shadow-pop"
      >
        Bỏ qua tới nội dung
      </a>

      <div className="min-h-screen bg-background md:grid md:grid-cols-[264px_1fr]">
        <aside className="sticky top-0 hidden h-screen flex-col overflow-hidden border-r border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
          <SidebarContent
            groups={visibleGroups}
            userName={userName}
            userAvatar={userAvatar}
            roleLabel={roleLabel}
            onLogout={() => setConfirmLogout(true)}
          />
        </aside>

        <div className="flex min-h-screen min-w-0 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur sm:gap-3 md:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <IconButton
                label="Mở menu điều hướng"
                variant="outline"
                size="sm"
                className="md:hidden"
                icon={<Menu strokeWidth={1.9} aria-hidden />}
                onClick={() => setMobileOpen(true)}
              />
              <div className="min-w-0">
                {navMatch !== null && !isRoot ? (
                  <div
                    aria-label="Breadcrumb"
                    className="hidden items-center gap-1 text-[11px] text-muted-foreground sm:flex"
                  >
                    {canGoDashboard ? (
                      <Link
                        to="/"
                        className="transition-colors hover:text-foreground"
                      >
                        {ADMIN_BASE_LABEL}
                      </Link>
                    ) : (
                      <span>{ADMIN_BASE_LABEL}</span>
                    )}
                    <ChevronRight
                      className="size-3 text-muted-foreground/60"
                      aria-hidden
                    />
                    <span>{navMatch.group.label}</span>
                    <ChevronRight
                      className="size-3 text-muted-foreground/60"
                      aria-hidden
                    />
                    <span className="font-medium text-foreground">
                      {navMatch.item.label}
                    </span>
                  </div>
                ) : null}
                <h1 className="truncate text-sm font-semibold tracking-tight text-foreground sm:text-base">
                  {pageTitle}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <IconButton
                label={themeLabel}
                title={themeLabel}
                variant="outline"
                size="sm"
                icon={
                  dark ? (
                    <Sun strokeWidth={1.8} aria-hidden />
                  ) : (
                    <Moon strokeWidth={1.8} aria-hidden />
                  )
                }
                onClick={toggle}
              />

              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={menuOpen}
                  aria-label="Mở menu tài khoản"
                  onClick={() => setMenuOpen(!menuOpen)}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border border-transparent px-1 py-1 transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring sm:border-border sm:bg-card sm:px-2",
                    menuOpen && "bg-muted",
                  )}
                >
                  <Avatar src={userAvatar} name={userName} size="sm" />
                  <span className="hidden min-w-0 text-left lg:block">
                    <span className="block max-w-[150px] truncate text-xs font-medium text-foreground">
                      {userName}
                    </span>
                    <span className="block max-w-[150px] truncate text-[10px] text-muted-foreground">
                      {roleLabel}
                    </span>
                  </span>
                  <ChevronDown
                    className="hidden size-3.5 text-muted-foreground lg:block"
                    strokeWidth={1.9}
                    aria-hidden
                  />
                </button>

                {menuOpen ? (
                  <div
                    role="menu"
                    className="animate-console-scale-in absolute top-full right-0 z-50 mt-2 w-64 overflow-hidden rounded-xl border border-border bg-card p-1.5 shadow-pop"
                  >
                    <div className="flex items-center gap-2.5 px-2.5 py-2">
                      <Avatar src={userAvatar} name={userName} size="md" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {userName}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {roleLabel}
                        </p>
                      </div>
                    </div>
                    <div className="my-1 h-px bg-border" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={toggle}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors outline-none hover:bg-muted focus-visible:bg-muted"
                    >
                      {dark ? (
                        <Sun className="size-4" strokeWidth={1.8} aria-hidden />
                      ) : (
                        <Moon className="size-4" strokeWidth={1.8} aria-hidden />
                      )}
                      {themeLabel}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmLogout(true);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-destructive transition-colors outline-none hover:bg-destructive/10 focus-visible:bg-destructive/10"
                    >
                      <LogOut className="size-4" strokeWidth={1.8} aria-hidden />
                      Đăng xuất
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </header>

          <main
            id="admin-main"
            tabIndex={-1}
            className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 outline-none sm:px-6 md:py-6"
          >
            <ErrorBoundary key={location.pathname}>
              <Outlet />
            </ErrorBoundary>
          </main>
        </div>
      </div>

      <Sheet
        open={mobileOpen}
        onOpenChange={setMobileOpen}
        side="left"
        hideHeader
        ariaLabel="Điều hướng quản trị"
        className="w-[280px] max-w-[85vw] border-r border-sidebar-border bg-sidebar p-0 text-sidebar-foreground"
        bodyClassName="flex min-h-0 flex-1 flex-col px-0 py-2"
      >
        <SidebarContent
          groups={visibleGroups}
          userName={userName}
          userAvatar={userAvatar}
          roleLabel={roleLabel}
          onNavigate={() => setMobileOpen(false)}
          onLogout={() => {
            setMobileOpen(false);
            setConfirmLogout(true);
          }}
          onClose={() => setMobileOpen(false)}
        />
      </Sheet>

      <LogoutConfirmDialog
        open={confirmLogout}
        onOpenChange={setConfirmLogout}
      />
    </>
  );
}
