import type { AdminUserListItem } from "@repo/types";
import { PERMISSION_CODES } from "@repo/types";
import {
  Avatar,
  Button,
  DataTable,
  DateTimeText,
  EmptyState,
  ErrorState,
  FilterBar,
  PageHeader,
  Pagination,
  SearchInput,
  StatusBadge,
  Tabs,
  type DataTableColumn,
} from "@repo/ui";
import { usePermissions, useSession } from "@repo/ui/vite";
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, Users } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { UserActionsMenu } from "../components/users/user-actions-menu";
import { UserStatusDialog } from "../components/users/user-status-dialog";
import { adminApi } from "../lib/admin-api";
import { adminKeys } from "../lib/query-keys";
import { getRoleScopeLabel } from "../lib/role-labels";
import type { UserAccountStatus } from "../lib/user-mutations";

const USERS_PAGE_SIZE = 20;

type StatusFilter = "all" | UserAccountStatus;

const STATUS_TABS: ReadonlyArray<{ value: StatusFilter; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang hoạt động" },
  { value: "locked", label: "Đã khóa" },
];

const parseStatusFilter = (value: string | null): StatusFilter =>
  value === "active" || value === "locked" ? value : "all";

const parsePage = (value: string | null): number => {
  if (value === null) return 1;

  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
};

function VerifiedMark() {
  return (
    <span
      className="inline-flex shrink-0 items-center text-status-green-fg"
      title="Đã xác minh"
    >
      <BadgeCheck className="size-3.5" aria-hidden />
      <span className="sr-only">Đã xác minh</span>
    </span>
  );
}

interface StatusTarget {
  userId: number;
  userName: string;
  nextStatus: UserAccountStatus;
}

export function UsersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const permissions = usePermissions();
  const session = useSession();
  const [statusTarget, setStatusTarget] = useState<StatusTarget | null>(null);

  const q = searchParams.get("q") ?? "";
  const status = parseStatusFilter(searchParams.get("status"));
  const page = parsePage(searchParams.get("page"));
  const searchTerm = q.trim();
  const hasActiveFilters = searchTerm !== "" || status !== "all";
  const canManageStatus = permissions.has(
    PERMISSION_CODES.ACCOUNTS_MANAGE_OTHERS,
  );
  const canAssignRole =
    permissions.has(PERMISSION_CODES.ROLE_ASSIGN) &&
    permissions.has(PERMISSION_CODES.ROLE_VIEW);
  const currentUserId = session.user?.id ?? null;

  const writeParams = (next: {
    q: string;
    status: StatusFilter;
    page: number;
  }) => {
    const params = new URLSearchParams();
    const nextQ = next.q.trim();

    if (nextQ !== "") params.set("q", nextQ);
    if (next.status !== "all") params.set("status", next.status);
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const requestStatus = status === "all" ? undefined : status;
  const queryParams = {
    page,
    limit: USERS_PAGE_SIZE,
    search: searchTerm === "" ? undefined : searchTerm,
    status: requestStatus,
  };

  const query = useQuery({
    queryKey: adminKeys.users(queryParams),
    queryFn: () => adminApi.listUsers(queryParams),
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const handleSearchChange = (value: string) => {
    if (value.trim() === searchTerm) return;

    writeParams({ q: value, status, page: 1 });
  };

  const handleStatusChange = (value: string) => {
    const nextStatus = parseStatusFilter(value);
    if (nextStatus === status) return;

    writeParams({ q: searchTerm, status: nextStatus, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({ q: searchTerm, status, page: Math.max(1, nextPage) });
  };

  const clearFilters = () => {
    writeParams({ q: "", status: "all", page: 1 });
  };

  const columns: DataTableColumn<AdminUserListItem>[] = [
    {
      key: "user",
      header: "Người dùng",
      width: "22%",
      cell: (user) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={user.avatar} name={user.fullName} size="md" />
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {user.fullName}
            </p>
            <p className="font-mono text-xs text-muted-foreground">#{user.id}</p>
          </div>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Liên hệ",
      width: "24%",
      cell: (user) => (
        <div className="min-w-0 space-y-1 text-xs">
          <div className="flex items-center gap-1.5 text-foreground">
            <span className="truncate">{user.phone}</span>
            {user.phoneVerifiedAt !== null ? <VerifiedMark /> : null}
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground">
            <span className="truncate">{user.email ?? "Chưa có email"}</span>
            {user.email !== null && user.emailVerifiedAt !== null ? (
              <VerifiedMark />
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "roles",
      header: "Vai trò",
      cell: (user) =>
        user.roles.length === 0 ? (
          <span className="text-xs text-muted-foreground">Chưa gán</span>
        ) : (
          <div className="flex flex-wrap gap-1">
            {user.roles.map((role) => (
              <span
                key={role.id}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-xs font-medium text-secondary-foreground"
              >
                {role.roleDisplayName}
                <span
                  className="text-[10px] font-normal text-muted-foreground"
                  title={role.scopeType}
                >
                  {getRoleScopeLabel(role.scopeType)}
                </span>
              </span>
            ))}
          </div>
        ),
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (user) => <StatusBadge domain="user" status={user.status} />,
    },
    {
      key: "lastLoginAt",
      header: "Đăng nhập cuối",
      hideBelow: "md",
      cell: (user) =>
        user.lastLoginAt === null ? (
          <span className="text-muted-foreground">Chưa đăng nhập</span>
        ) : (
          <DateTimeText
            value={user.lastLoginAt}
            mode="relative"
            className="text-muted-foreground"
          />
        ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Thao tác</span>,
      align: "right",
      hideBelow: "md",
      width: "56px",
      cell: (user) => (
        <div
          className="flex justify-end"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <UserActionsMenu
            user={user}
            canManageStatus={canManageStatus}
            canAssignRole={canAssignRole}
            isSelf={currentUserId !== null && currentUserId === user.id}
            onView={() => navigate(`/users/${user.id}`)}
            onAssignRole={() => navigate(`/users/${user.id}?assignRole=1`)}
            onToggleStatus={() =>
              setStatusTarget({
                userId: user.id,
                userName: user.fullName,
                nextStatus: user.status === "locked" ? "active" : "locked",
              })
            }
          />
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Người dùng"
        description="Quản lý tài khoản và phân quyền truy cập. Chọn Gán vai trò hoặc mở chi tiết người dùng để gán, thu hồi vai trò."
      />

      <FilterBar
        onReset={hasActiveFilters ? clearFilters : undefined}
        resetLabel="Xoá bộ lọc"
      >
        <Tabs
          variant="pill"
          ariaLabel="Lọc người dùng theo trạng thái"
          items={STATUS_TABS.map((tab) => ({
            value: tab.value,
            label: tab.label,
          }))}
          value={status}
          onValueChange={handleStatusChange}
        />
        <SearchInput
          value={q}
          onChange={handleSearchChange}
          placeholder="Tên, SĐT hoặc email…"
          ariaLabel="Tìm người dùng theo tên, số điện thoại hoặc email"
          debounceMs={300}
          className="sm:ml-auto"
        />
      </FilterBar>

      {query.isError ? (
        <ErrorState
          title="Không thể tải danh sách người dùng"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(user) => user.id}
            loading={query.isPending}
            skeletonRows={8}
            onRowClick={(user) => navigate(`/users/${user.id}`)}
            ariaLabel="Danh sách người dùng"
            empty={
              <EmptyState
                icon={<Users className="size-5" strokeWidth={1.8} />}
                title="Không tìm thấy người dùng"
                description={
                  hasActiveFilters
                    ? "Không có tài khoản nào khớp với bộ lọc hiện tại. Hãy thử từ khóa khác hoặc xoá bộ lọc."
                    : "Chưa có tài khoản người dùng nào trong hệ thống."
                }
                action={
                  hasActiveFilters ? (
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      Xoá bộ lọc
                    </Button>
                  ) : undefined
                }
              />
            }
          />

          {pagination !== null && pagination.total > 0 ? (
            <Pagination
              className="mt-4"
              page={pagination.page}
              limit={pagination.limit}
              total={pagination.total}
              totalPages={pagination.totalPages}
              onPageChange={handlePageChange}
              itemLabel="người dùng"
            />
          ) : null}
        </>
      )}

      {statusTarget !== null ? (
        <UserStatusDialog
          open
          onOpenChange={(open) => {
            if (!open) setStatusTarget(null);
          }}
          userId={statusTarget.userId}
          userName={statusTarget.userName}
          targetStatus={statusTarget.nextStatus}
        />
      ) : null}
    </div>
  );
}
