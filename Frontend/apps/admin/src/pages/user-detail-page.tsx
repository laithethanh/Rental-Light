import { ApiError } from "@repo/api-client";
import {
  PERMISSION_CODES,
  type RoleAssignmentSummary,
  type SessionInfo,
} from "@repo/types";
import {
  Avatar,
  Button,
  DataTable,
  DateTimeText,
  DetailSection,
  EmptyState,
  ErrorState,
  ForbiddenState,
  KeyValueList,
  NotFoundState,
  PageHeader,
  StatusBadge,
  type DataTableColumn,
  type KeyValueItem,
} from "@repo/ui";
import { usePermissions, useSession } from "@repo/ui/vite";
import { useQuery } from "@tanstack/react-query";
import {
  ChevronRight,
  Info,
  Lock,
  Plus,
  ShieldCheck,
  Unlock,
  UserMinus,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AssignRoleDialog } from "../components/users/assign-role-dialog";
import { RevokeRoleDialog } from "../components/users/revoke-role-dialog";
import { UserDetailSkeleton } from "../components/users/user-detail-skeleton";
import { UserStatusDialog } from "../components/users/user-status-dialog";
import { adminApi } from "../lib/admin-api";
import { adminKeys } from "../lib/query-keys";
import { getRoleScopeLabel } from "../lib/role-labels";
import { getApiErrorCode } from "../lib/user-mutations";

function DetailBreadcrumb() {
  return (
    <>
      <Link to="/users" className="transition-colors hover:text-foreground">
        Người dùng
      </Link>
      <ChevronRight className="size-3.5" aria-hidden />
      <span className="text-foreground">Chi tiết</span>
    </>
  );
}

const parseUserId = (value: string | undefined): number | null => {
  if (value === undefined || !/^\d+$/.test(value)) return null;

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

function InvalidUserLink() {
  const navigate = useNavigate();

  return (
    <div>
      <PageHeader
        backTo="/users"
        breadcrumb={<DetailBreadcrumb />}
        title="Liên kết không hợp lệ"
        description="Không thể xác định người dùng cần xem."
      />
      <NotFoundState
        title="Liên kết không hợp lệ"
        message="Mã người dùng không hợp lệ."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/users")}
          >
            Về danh sách người dùng
          </Button>
        }
      />
    </div>
  );
}

export function UserDetailPage() {
  const { userId: userIdParam } = useParams<{ userId: string }>();
  const validUserId = parseUserId(userIdParam);

  if (validUserId === null) {
    return <InvalidUserLink />;
  }

  return <UserDetailContent key={validUserId} userId={validUserId} />;
}

function UserDetailContent({ userId }: { userId: number }) {
  const navigate = useNavigate();
  const permissions = usePermissions();
  const session = useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(
    () => searchParams.get("assignRole") === "1",
  );
  const [revokeTarget, setRevokeTarget] =
    useState<RoleAssignmentSummary | null>(null);

  const handleAssignOpenChange = (open: boolean) => {
    setAssignOpen(open);

    if (!open && searchParams.get("assignRole") === "1") {
      const next = new URLSearchParams(searchParams);
      next.delete("assignRole");
      setSearchParams(next, { replace: true });
    }
  };

  const query = useQuery({
    queryKey: adminKeys.user(userId),
    queryFn: () => adminApi.getUser(userId),
  });

  if (query.isError) {
    const errorStatus =
      query.error instanceof ApiError ? query.error.status : undefined;
    const errorCode = getApiErrorCode(query.error);
    const isNotFound = errorStatus === 404 || errorCode === "USER_NOT_FOUND";
    const isForbidden = errorStatus === 403;

    return (
      <div>
        <PageHeader
          backTo="/users"
          breadcrumb={<DetailBreadcrumb />}
          title="Chi tiết người dùng"
          description="Không thể tải hồ sơ người dùng."
        />
        {isNotFound ? (
          <NotFoundState
            title="Không tìm thấy người dùng"
            message="Người dùng này không tồn tại hoặc đã bị xoá."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/users")}
              >
                Về danh sách người dùng
              </Button>
            }
          />
        ) : isForbidden ? (
          <ForbiddenState
            permission={PERMISSION_CODES.ACCOUNTS_VIEW}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/users")}
              >
                Về danh sách người dùng
              </Button>
            }
          />
        ) : (
          <ErrorState
            title="Không thể tải chi tiết người dùng"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        )}
      </div>
    );
  }

  if (query.isPending || query.data === undefined) {
    return <UserDetailSkeleton />;
  }

  const detail = query.data;
  const user = detail.user;
  const isLocked = user.status === "locked";
  const isSelf = session.user?.id === user.id;
  const canManageStatus = permissions.has(
    PERMISSION_CODES.ACCOUNTS_MANAGE_OTHERS,
  );
  const canAssignRole = permissions.has(PERMISSION_CODES.ROLE_ASSIGN);
  const canViewRoles = permissions.has(PERMISSION_CODES.ROLE_VIEW);
  const canGrantRole = canAssignRole && canViewRoles;

  const lockSelfBlocked = isSelf && !isLocked;
  const lockBlockedReason = lockSelfBlocked
    ? "Bạn không thể tự khóa tài khoản của mình."
    : undefined;
  const assignBlockedReason = isSelf
    ? "Bạn không thể tự thay đổi vai trò của mình."
    : isLocked
      ? "Không thể gán vai trò cho tài khoản đang bị khóa."
      : undefined;
  const assignDisabled = assignBlockedReason !== undefined;
  const revokeBlockedReason = isSelf
    ? "Bạn không thể tự thu hồi vai trò của mình."
    : undefined;

  const accountItems: KeyValueItem[] = [
    { label: "Họ và tên", value: user.fullName },
    { label: "Mã người dùng", value: `#${user.id}`, mono: true },
    { label: "Số điện thoại", value: user.phone },
    {
      label: "Email",
      value:
        user.email === null ? (
          <span className="text-muted-foreground">Chưa có email</span>
        ) : (
          user.email
        ),
    },
    {
      label: "Xác minh SĐT",
      value:
        user.phoneVerifiedAt === null ? (
          <span className="text-muted-foreground">Chưa xác minh</span>
        ) : (
          <DateTimeText value={user.phoneVerifiedAt} />
        ),
    },
    {
      label: "Xác minh email",
      value:
        user.emailVerifiedAt === null ? (
          <span className="text-muted-foreground">Chưa xác minh</span>
        ) : (
          <DateTimeText value={user.emailVerifiedAt} />
        ),
    },
    {
      label: "Đăng nhập cuối",
      value:
        user.lastLoginAt === null ? (
          <span className="text-muted-foreground">Chưa đăng nhập</span>
        ) : (
          <DateTimeText value={user.lastLoginAt} mode="relative" />
        ),
    },
    {
      label: "Tạo lúc",
      value: <DateTimeText value={user.createdAt} />,
    },
    {
      label: "Cập nhật lúc",
      value: <DateTimeText value={user.updatedAt} />,
    },
  ];

  const sessionColumns: DataTableColumn<SessionInfo>[] = [
    {
      key: "device",
      header: "Thiết bị",
      width: "40%",
      cell: (item) => (
        <div className="flex min-w-0 items-start gap-2">
          {item.isCurrent ? (
            <span
              className="mt-1.5 inline-flex size-2 shrink-0 rounded-full bg-status-green-fg"
              aria-hidden
            />
          ) : null}
          <div className="min-w-0 space-y-1">
            <p className="line-clamp-2 max-w-md break-words text-xs text-foreground">
              {item.userAgent ?? "Không rõ thiết bị"}
            </p>
            {item.isCurrent ? (
              <span className="inline-flex items-center rounded-full bg-status-green-bg px-1.5 py-0.5 text-[10px] font-medium text-status-green-fg">
                Hiện tại
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "ipAddress",
      header: "Địa chỉ IP",
      hideBelow: "md",
      cell: (item) =>
        item.ipAddress === null ? (
          <span className="text-muted-foreground">Không rõ</span>
        ) : (
          <span className="font-mono text-xs">{item.ipAddress}</span>
        ),
    },
    {
      key: "lastUsedAt",
      header: "Dùng cuối",
      cell: (item) =>
        item.lastUsedAt === null ? (
          <span className="text-muted-foreground">Chưa sử dụng</span>
        ) : (
          <DateTimeText
            value={item.lastUsedAt}
            className="text-muted-foreground"
          />
        ),
    },
    {
      key: "absoluteExpiresAt",
      header: "Hết hạn",
      hideBelow: "md",
      cell: (item) => (
        <DateTimeText
          value={item.absoluteExpiresAt}
          className="text-muted-foreground"
        />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        backTo="/users"
        breadcrumb={<DetailBreadcrumb />}
        title={
          <span className="flex min-w-0 items-center gap-3">
            <Avatar src={user.avatar} name={user.fullName} size="lg" />
            <span className="min-w-0">
              <span className="block truncate">{user.fullName}</span>
              <span className="mt-0.5 block font-mono text-xs font-normal text-muted-foreground">
                #{user.id}
              </span>
            </span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="user" status={user.status} />
            <span>
              Đăng ký <DateTimeText value={user.createdAt} mode="date" />
            </span>
          </span>
        }
        actions={
          canManageStatus ? (
            <span className="inline-flex flex-col items-end gap-1">
              <Button
                variant="outline"
                size="md"
                disabled={lockSelfBlocked}
                title={lockBlockedReason}
                aria-describedby={
                  lockBlockedReason !== undefined
                    ? "user-lock-blocked-reason"
                    : undefined
                }
                className={
                  isLocked
                    ? undefined
                    : "border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/30"
                }
                leftIcon={
                  isLocked ? (
                    <Unlock className="size-4" aria-hidden />
                  ) : (
                    <Lock className="size-4" aria-hidden />
                  )
                }
                onClick={() => setStatusDialogOpen(true)}
              >
                {isLocked ? "Mở khóa tài khoản" : "Khóa tài khoản"}
              </Button>
              {lockBlockedReason !== undefined ? (
                <span
                  id="user-lock-blocked-reason"
                  className="max-w-[240px] text-right text-[11px] leading-snug text-muted-foreground"
                >
                  {lockBlockedReason}
                </span>
              ) : null}
            </span>
          ) : undefined
        }
        className="pb-2"
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <DetailSection
          title="Thông tin tài khoản"
          description="Thông tin nhận diện và liên hệ."
        >
          <KeyValueList items={accountItems} />
        </DetailSection>

        <DetailSection
          title={
            <span className="flex items-center gap-2">
              <ShieldCheck
                className="size-4 text-primary"
                strokeWidth={1.9}
                aria-hidden
              />
              Vai trò đang hoạt động
            </span>
          }
          description="Mỗi tài khoản chỉ giữ một vai trò đang hoạt động."
          actions={
            canGrantRole ? (
              <span className="inline-flex flex-col items-end gap-1">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={assignDisabled}
                  title={assignBlockedReason}
                  aria-describedby={
                    assignBlockedReason !== undefined
                      ? "user-assign-blocked-reason"
                      : undefined
                  }
                  leftIcon={<Plus className="size-4" aria-hidden />}
                  onClick={() => handleAssignOpenChange(true)}
                >
                  Gán vai trò
                </Button>
                {assignBlockedReason !== undefined ? (
                  <span
                    id="user-assign-blocked-reason"
                    className="max-w-[220px] text-right text-[11px] leading-snug text-muted-foreground"
                  >
                    {assignBlockedReason}
                  </span>
                ) : null}
              </span>
            ) : undefined
          }
        >
          {user.roles.length === 0 ? (
            <EmptyState
              compact
              icon={
                <ShieldCheck className="size-5" strokeWidth={1.8} aria-hidden />
              }
              title="Chưa có vai trò"
              description="Người dùng này chưa được gán vai trò nào."
            />
          ) : (
            <ul className="space-y-3">
              {user.roles.map((role) => (
                <li
                  key={role.id}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-background/40 p-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className="text-sm font-semibold text-foreground"
                        title={role.roleName}
                      >
                        {role.roleDisplayName}
                      </p>
                      <span
                        className="inline-flex items-center rounded-md border border-border bg-secondary/60 px-1.5 py-0.5 text-[10px] text-secondary-foreground"
                        title={role.scopeType}
                      >
                        {getRoleScopeLabel(role.scopeType)}
                      </span>
                    </div>
                    <p className="font-mono text-[10px] text-muted-foreground">
                      Mã vai trò: {role.roleName}
                    </p>
                    <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <div className="flex gap-1">
                        <dt>Gán lúc:</dt>
                        <dd className="text-foreground">
                          <DateTimeText value={role.grantedAt} />
                        </dd>
                      </div>
                      <div className="flex gap-1">
                        <dt>Hết hạn:</dt>
                        <dd className="text-foreground">
                          {role.expiresAt === null ? (
                            "Không giới hạn"
                          ) : (
                            <DateTimeText value={role.expiresAt} />
                          )}
                        </dd>
                      </div>
                      <div className="flex gap-1">
                        <dt>Người gán:</dt>
                        <dd className="text-foreground">
                          {role.grantedBy === null ? (
                            "Hệ thống"
                          ) : (
                            <Link
                              to={`/users/${role.grantedBy}`}
                              title={role.grantedByName ?? `Người dùng #${role.grantedBy}`}
                              className="rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                            >
                              {role.grantedByName ?? `Người dùng #${role.grantedBy}`}
                            </Link>
                          )}
                        </dd>
                      </div>
                    </dl>
                  </div>
                  {canAssignRole ? (
                    <div className="flex flex-col items-start gap-1 sm:items-end">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={isSelf}
                        title={revokeBlockedReason}
                        aria-describedby={
                          revokeBlockedReason !== undefined
                            ? "user-revoke-blocked-reason"
                            : undefined
                        }
                        leftIcon={<UserMinus className="size-4" aria-hidden />}
                        onClick={() => setRevokeTarget(role)}
                      >
                        Thu hồi
                      </Button>
                      {revokeBlockedReason !== undefined ? (
                        <span
                          id="user-revoke-blocked-reason"
                          className="max-w-[220px] text-[11px] leading-snug text-muted-foreground sm:text-right"
                        >
                          {revokeBlockedReason}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </DetailSection>
      </div>

      <DetailSection
        title="Phiên đăng nhập"
        description="Các phiên đang hoạt động của tài khoản này."
      >
        <div className="mb-3 flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Quản trị viên có thể xem các phiên đang hoạt động. Tính năng thu hồi
            phiên sẽ được bổ sung ở phiên bản sau.
          </span>
        </div>
        <DataTable
          columns={sessionColumns}
          rows={detail.sessions}
          rowKey={(item) => item.id}
          ariaLabel={`Phiên đăng nhập của ${user.fullName}`}
          empty={
            <EmptyState
              compact
              title="Chưa có phiên đăng nhập"
              description="Tài khoản này chưa có phiên đăng nhập nào."
            />
          }
        />
      </DetailSection>

      {canManageStatus ? (
        <UserStatusDialog
          open={statusDialogOpen}
          onOpenChange={setStatusDialogOpen}
          userId={user.id}
          userName={user.fullName}
          targetStatus={isLocked ? "active" : "locked"}
        />
      ) : null}

      {canGrantRole ? (
        <AssignRoleDialog
          open={assignOpen && !assignDisabled}
          onOpenChange={handleAssignOpenChange}
          userId={user.id}
          userName={user.fullName}
        />
      ) : null}

      {revokeTarget !== null ? (
        <RevokeRoleDialog
          open
          onOpenChange={(open) => {
            if (!open) setRevokeTarget(null);
          }}
          userId={user.id}
          userName={user.fullName}
          assignment={revokeTarget}
        />
      ) : null}
    </div>
  );
}
