import type { RoleWithPermissions } from "@repo/types";
import { PERMISSION_CODES } from "@repo/types";
import {
  Button,
  EmptyState,
  ErrorState,
  PageHeader,
  SearchInput,
  Select,
  Skeleton,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  ChevronDown,
  ChevronRight,
  CircleSlash,
  Info,
  KeyRound,
  SearchX,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { adminApi } from "../lib/admin-api";
import { cn } from "../lib/cn";
import { adminKeys } from "../lib/query-keys";
import { getRoleScopeLabel } from "../lib/role-labels";

type RolePermission = RoleWithPermissions["permissions"][number];
type RoleScopeType = RoleWithPermissions["scopeType"];

const DESKTOP_QUERY = "(min-width: 768px)";

const MODULE_ORDER = [
  "accounts",
  "role",
  "house",
  "room",
  "service",
  "meter",
  "request",
  "deposit",
  "contract",
  "move_out",
  "settlement",
  "bill",
  "payment",
  "maintenance",
  "review",
  "report",
  "chat",
  "listing",
  "subscription",
  "system",
] as const;

const MODULE_LABELS: Record<string, string> = {
  accounts: "Tài khoản",
  role: "Vai trò & quyền",
  house: "Nhà",
  room: "Phòng",
  service: "Dịch vụ",
  meter: "Chỉ số điện nước",
  request: "Yêu cầu thuê",
  deposit: "Đặt cọc",
  contract: "Hợp đồng",
  move_out: "Trả phòng",
  settlement: "Quyết toán",
  bill: "Hóa đơn",
  payment: "Thanh toán",
  maintenance: "Sự cố",
  review: "Đánh giá",
  report: "Báo cáo",
  chat: "Tin nhắn",
  listing: "Tin đăng",
  subscription: "Gói quản lý",
  system: "Hệ thống",
};

const MODULE_RANK = new Map<string, number>(
  MODULE_ORDER.map((module, index): [string, number] => [module, index]),
);

function getModuleLabel(module: string): string {
  return MODULE_LABELS[module] ?? module;
}

function compareModules(left: string, right: string): number {
  const leftRank = MODULE_RANK.get(left) ?? MODULE_ORDER.length;
  const rightRank = MODULE_RANK.get(right) ?? MODULE_ORDER.length;

  if (leftRank !== rightRank) return leftRank - rightRank;

  return getModuleLabel(left).localeCompare(getModuleLabel(right), "vi");
}

const SCOPE_META: Record<
  RoleScopeType,
  { className: string; label: string }
> = {
  platform: {
    className: "bg-status-indigo-bg text-status-indigo-fg",
    label: "Phạm vi toàn hệ thống",
  },
  self: {
    className: "bg-status-gray-bg text-status-gray-fg",
    label: "Phạm vi dữ liệu tự quản lý",
  },
};

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window === "undefined"
      ? true
      : window.matchMedia(DESKTOP_QUERY).matches,
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia(DESKTOP_QUERY);
    const handleChange = () => setIsDesktop(mediaQuery.matches);

    handleChange();
    mediaQuery.addEventListener("change", handleChange);

    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  return isDesktop;
}

function ScopeBadge({
  scope,
  className,
}: {
  scope: RoleScopeType;
  className?: string;
}) {
  const meta = SCOPE_META[scope];
  const label = getRoleScopeLabel(scope);

  return (
    <span
      title={`${scope} (${meta.label})`}
      aria-label={`${label} (${meta.label})`}
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] leading-none font-medium",
        meta.className,
        className,
      )}
    >
      {label}
    </span>
  );
}

function SystemBadge() {
  return (
    <span className="inline-flex items-center rounded-full border border-border bg-muted/60 px-1.5 py-0.5 text-[10px] leading-none font-medium text-muted-foreground">
      Hệ thống
    </span>
  );
}

function getActivePermissionCount(role: RoleWithPermissions): number {
  return role.permissions.filter((permission) => permission.isActive).length;
}

function RoleIdentity({ role }: { role: RoleWithPermissions }) {
  const activeCount = getActivePermissionCount(role);

  return (
    <>
      <span className="flex flex-wrap items-center gap-1.5">
        <span className="truncate text-sm font-semibold text-foreground">
          {role.displayName}
        </span>
        {role.isSystem ? <SystemBadge /> : null}
      </span>
      <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <code className="font-mono text-[11px] text-muted-foreground">
          {role.name}
        </code>
        <ScopeBadge scope={role.scopeType} />
        <span
          title="Số quyền đang hoạt động"
          className="text-xs text-muted-foreground"
        >
          <span className="font-medium tabular-nums text-foreground">
            {activeCount}
          </span>{" "}
          quyền
        </span>
      </span>
    </>
  );
}

function RoleCard({
  role,
  selected,
  onSelect,
}: {
  role: RoleWithPermissions;
  selected: boolean;
  onSelect: (name: string) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-controls="role-detail-panel"
      onClick={() => onSelect(role.name)}
      className={cn(
        "relative w-full rounded-xl border bg-card p-3.5 text-left shadow-card transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        selected
          ? "border-primary/60 bg-secondary/45 ring-1 ring-primary/15"
          : "border-border hover:border-primary/40 hover:bg-muted/40",
      )}
    >
      {selected ? (
        <span
          aria-hidden
          className="absolute inset-y-3 left-0 w-[3px] rounded-full bg-primary"
        />
      ) : null}
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <RoleIdentity role={role} />
        </span>
        <ChevronRight
          className={cn(
            "mt-0.5 size-4 shrink-0 transition-colors",
            selected ? "text-primary" : "text-muted-foreground",
          )}
          strokeWidth={1.9}
          aria-hidden
        />
      </span>
    </button>
  );
}

function ModuleGroup({
  module,
  permissions,
}: {
  module: string;
  permissions: readonly RolePermission[];
}) {
  return (
    <section
      aria-label={getModuleLabel(module)}
      className="overflow-hidden rounded-xl border border-border"
    >
      <header className="flex items-center justify-between gap-2 bg-muted/50 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <h3 className="truncate text-xs font-semibold text-foreground">
            {getModuleLabel(module)}
          </h3>
          <code className="truncate font-mono text-[10px] text-muted-foreground">
            {module}
          </code>
        </div>
        <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
          {permissions.length} quyền
        </span>
      </header>
      <ul className="divide-y divide-border">
        {permissions.map((permission) => (
          <li
            key={permission.id}
            className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          >
            <div className="min-w-0">
              <code className="inline-block rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] font-medium text-foreground">
                {permission.code}
              </code>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                {permission.description !== null &&
                permission.description.trim() !== ""
                  ? permission.description
                  : "Chưa có mô tả"}
              </p>
            </div>
            <span
              className={cn(
                "inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] leading-none font-medium",
                permission.isActive
                  ? "bg-status-green-bg text-status-green-fg"
                  : "bg-status-gray-bg text-status-gray-fg",
              )}
            >
              {permission.isActive ? (
                <Check className="size-3" strokeWidth={2.2} aria-hidden />
              ) : (
                <CircleSlash className="size-3" strokeWidth={2} aria-hidden />
              )}
              {permission.isActive ? "Hoạt động" : "Tắt"}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function RoleDetailContent({ role }: { role: RoleWithPermissions }) {
  const [search, setSearch] = useState("");
  const [moduleFilter, setModuleFilter] = useState("all");

  const totalPermissions = role.permissions.length;
  const activePermissions = getActivePermissionCount(role);

  const moduleOptions = useMemo(
    () =>
      [...new Set(role.permissions.map((permission) => permission.module))].sort(
        compareModules,
      ),
    [role.permissions],
  );

  const searchQuery = search.trim().toLowerCase();
  const hasFilters = searchQuery !== "" || moduleFilter !== "all";

  const filtered = useMemo(
    () =>
      role.permissions.filter((permission) => {
        if (moduleFilter !== "all" && permission.module !== moduleFilter) {
          return false;
        }

        if (searchQuery === "") return true;

        return (
          permission.code.toLowerCase().includes(searchQuery) ||
          (permission.description ?? "").toLowerCase().includes(searchQuery)
        );
      }),
    [moduleFilter, role.permissions, searchQuery],
  );

  const groups = useMemo(() => {
    const byModule = new Map<string, RolePermission[]>();

    for (const permission of filtered) {
      const existing = byModule.get(permission.module);

      if (existing === undefined) {
        byModule.set(permission.module, [permission]);
      } else {
        existing.push(permission);
      }
    }

    return [...byModule.entries()].sort(([left], [right]) =>
      compareModules(left, right),
    );
  }, [filtered]);

  const clearFilters = () => {
    setSearch("");
    setModuleFilter("all");
  };

  return (
    <div>
      <div className="border-b border-border p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
          <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
            {role.displayName}
          </h2>
          <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            {role.name}
          </code>
          {role.isSystem ? <SystemBadge /> : null}
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground">
          <ScopeBadge scope={role.scopeType} />
          <span className="inline-flex items-center gap-1" title="Tổng số quyền">
            <KeyRound className="size-3.5" strokeWidth={1.8} aria-hidden />
            <span className="font-medium tabular-nums text-foreground">
              {totalPermissions}
            </span>
            quyền
          </span>
          <span
            className="inline-flex items-center gap-1"
            title="Số quyền đang hoạt động"
          >
            <Check
              className="size-3.5 text-status-green-fg"
              strokeWidth={2}
              aria-hidden
            />
            <span className="font-medium tabular-nums text-foreground">
              {activePermissions}
            </span>
            đang hoạt động
          </span>
        </div>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {role.description !== null && role.description.trim() !== ""
            ? role.description
            : "Vai trò này chưa có mô tả."}
        </p>
      </div>

      <div className="border-b border-border p-4 sm:p-5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Tìm theo mã hoặc mô tả quyền…"
            ariaLabel="Tìm quyền theo mã hoặc mô tả"
            debounceMs={200}
            className="sm:max-w-sm"
          />
          <Select
            aria-label="Lọc quyền theo module"
            value={moduleFilter}
            disabled={totalPermissions === 0}
            onChange={(event) => setModuleFilter(event.target.value)}
            className="h-9 sm:w-56"
          >
            <option value="all">Tất cả module</option>
            {moduleOptions.map((module) => (
              <option key={module} value={module}>
                {getModuleLabel(module)}
              </option>
            ))}
          </Select>
          <div className="flex items-center justify-between gap-2 sm:ml-auto sm:justify-end">
            <span className="text-xs whitespace-nowrap tabular-nums text-muted-foreground">
              {filtered.length}/{totalPermissions} quyền
            </span>
            {hasFilters ? (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                Xoá lọc
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5">
        {totalPermissions === 0 ? (
          <EmptyState
            compact
            icon={<KeyRound className="size-4" strokeWidth={1.8} />}
            title="Vai trò chưa có quyền"
            description="Vai trò này chưa được gán quyền nào trong hệ thống."
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon={<SearchX className="size-4" strokeWidth={1.8} />}
            title="Không tìm thấy quyền"
            description="Không có quyền nào khớp với từ khóa hoặc module đã chọn."
            action={
              <Button variant="outline" size="sm" onClick={clearFilters}>
                Xoá lọc
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
            {groups.map(([module, permissions]) => (
              <ModuleGroup
                key={module}
                module={module}
                permissions={permissions}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function RolesSkeleton() {
  return (
    <div
      role="status"
      aria-label="Đang tải danh sách vai trò"
      className="grid gap-4 md:grid-cols-[340px_minmax(0,1fr)] md:items-start"
    >
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="rounded-xl border border-border bg-card p-3.5 shadow-card"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-32" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="size-4" rounded="sm" />
            </div>
            <div className="mt-3 flex items-center gap-2">
              <Skeleton className="h-4 w-14" rounded="full" />
              <Skeleton className="h-4 w-16" rounded="full" />
            </div>
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <div className="space-y-2.5 border-b border-border p-4 sm:p-5">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-3.5 w-64" />
          <Skeleton className="h-3 w-full max-w-lg" />
        </div>
        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Skeleton className="h-9 w-full sm:max-w-sm" rounded="lg" />
            <Skeleton className="h-9 w-full sm:w-56" rounded="lg" />
          </div>
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="flex items-center justify-between bg-muted/50 px-3 py-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
            <div className="space-y-3 p-3">
              <Skeleton className="h-3.5 w-40" />
              <Skeleton className="h-3 w-2/3" />
            </div>
            <div className="space-y-3 border-t border-border p-3">
              <Skeleton className="h-3.5 w-48" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-border">
            <div className="flex items-center justify-between bg-muted/50 px-3 py-2">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-14" />
            </div>
            <div className="space-y-3 p-3">
              <Skeleton className="h-3.5 w-44" />
              <Skeleton className="h-3 w-3/5" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RolesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const permissions = usePermissions();
  const isDesktop = useIsDesktop();
  const roleParam = searchParams.get("role");

  const query = useQuery({
    queryKey: adminKeys.roles(),
    queryFn: () => adminApi.listRoles(),
    staleTime: 60_000,
  });

  const roles = query.data ?? [];
  const selectedRole =
    roles.find((role) => role.name === roleParam) ?? roles[0] ?? null;
  const canAssignRole = permissions.has(PERMISSION_CODES.ROLE_ASSIGN);

  const selectRole = (name: string) => {
    if (roleParam === name) return;

    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set("role", name);
        return next;
      },
      { replace: true },
    );
  };

  useEffect(() => {
    const list = query.data;

    if (list === undefined || list.length === 0) return;
    if (roleParam !== null && list.some((role) => role.name === roleParam)) {
      return;
    }

    const fallback = list[0];

    if (fallback === undefined) return;

    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        next.set("role", fallback.name);
        return next;
      },
      { replace: true },
    );
  }, [query.data, roleParam, setSearchParams]);

  return (
    <div>
      <PageHeader
        title="Vai trò & quyền"
        description="Các vai trò đang được cấu hình trên nền tảng. Việc gán hoặc thu hồi vai trò được thực hiện tại trang Người dùng."
        actions={
          canAssignRole ? (
            <Button
              variant="outline"
              size="sm"
              leftIcon={<Users aria-hidden />}
              title="Mở trang Người dùng để chọn người cần gán vai trò"
              onClick={() => navigate("/users")}
            >
              Chọn người dùng để gán vai trò
            </Button>
          ) : undefined
        }
      />

      {query.isError ? (
        <ErrorState
          title="Không thể tải vai trò & quyền"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : query.isPending ? (
        <RolesSkeleton />
      ) : roles.length === 0 || selectedRole === null ? (
        <EmptyState
          icon={<ShieldCheck className="size-5" strokeWidth={1.8} />}
          title="Chưa có vai trò"
          description="Hệ thống chưa cấu hình vai trò nào để hiển thị."
        />
      ) : isDesktop ? (
        <div className="grid gap-4 md:grid-cols-[340px_minmax(0,1fr)] md:items-start">
          <div className="space-y-2 md:sticky md:top-20">
            <div className="flex items-center justify-between px-1 pb-1">
              <h2 className="text-xs font-semibold text-muted-foreground">
                Vai trò
              </h2>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {roles.length}
              </span>
            </div>
            <ul className="space-y-2" aria-label="Chọn vai trò">
              {roles.map((role) => (
                <li key={role.name}>
                  <RoleCard
                    role={role}
                    selected={role.name === selectedRole.name}
                    onSelect={selectRole}
                  />
                </li>
              ))}
            </ul>
          </div>
          <div
            id="role-detail-panel"
            className="rounded-xl border border-border bg-card shadow-card"
          >
            <RoleDetailContent key={selectedRole.name} role={selectedRole} />
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {roles.map((role) => {
            const open = role.name === selectedRole.name;
            const panelId = `role-accordion-${role.id}`;

            return (
              <section
                key={role.name}
                className={cn(
                  "overflow-hidden rounded-xl border bg-card shadow-card",
                  open ? "border-primary/60" : "border-border",
                )}
              >
                <h2>
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => selectRole(role.name)}
                    className="flex w-full items-start gap-3 p-3.5 text-left transition-colors outline-none hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <span className="min-w-0 flex-1">
                      <RoleIdentity role={role} />
                    </span>
                    <ChevronDown
                      className={cn(
                        "mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform",
                        open && "rotate-180 text-primary",
                      )}
                      strokeWidth={1.9}
                      aria-hidden
                    />
                  </button>
                </h2>
                {open ? (
                  <div id={panelId} className="border-t border-border">
                    <RoleDetailContent key={role.name} role={role} />
                  </div>
                ) : (
                  <div id={panelId} hidden />
                )}
              </section>
            );
          })}
        </div>
      )}

      {!query.isError && !query.isPending && roles.length > 0 ? (
        <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
          <Info
            className="mt-0.5 size-3.5 shrink-0"
            strokeWidth={1.8}
            aria-hidden
          />
          Việc tạo, sửa hoặc xoá vai trò sẽ được thực hiện tại cấu hình hệ thống
          trong phiên bản tiếp theo.
        </p>
      ) : null}
    </div>
  );
}
