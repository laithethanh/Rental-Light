import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { changePasswordSchema, type ChangePasswordInput } from "@repo/contracts";
import type { SessionInfo } from "@repo/types";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Tabs,
  TextField,
  toast,
  useImageCrop,
} from "@repo/ui";
import { useSession } from "@repo/ui/vite";
import {
  Camera,
  CheckCircle2,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  Mail,
  MonitorSmartphone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PasswordStrength } from "../components/auth/password-strength";
import {
  ContactChangeDialog,
  type ContactChannel,
} from "../components/settings/contact-change-dialog";
import { PageHeader } from "../components/ui/page-header";
import { ImageViewer } from "../components/ui/image-viewer";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { accountAuthApi, meApi, uploadApi } from "../lib/account-api";
import { getErrorMessage } from "../lib/errors";
import { formatDateTimeValue, formatRelative, getInitials } from "../lib/format";
import { parseUserAgent } from "../lib/user-agent";
import { queryKeys } from "../lib/query-keys";
import { isSmsOtpEnabled } from "../lib/sms-otp";

const TAB_VALUES = ["account", "security", "sessions", "danger"] as const;
type TabValue = (typeof TAB_VALUES)[number];
const MAX_AVATAR_BYTES = 10 * 1024 * 1024;

const isTabValue = (value: string | null): value is TabValue =>
  value !== null && (TAB_VALUES as readonly string[]).includes(value);

export function SettingsPage() {
  const session = useSession();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab: TabValue = isTabValue(tabParam) ? tabParam : "account";

  const setTab = (next: string) => {
    if (!isTabValue(next)) return;
    const params = new URLSearchParams(searchParams);
    params.set("tab", next);
    setSearchParams(params, { replace: true });
  };

  const user = session.user;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Cài đặt tài khoản"
        description="Quản lý thông tin liên hệ, mật khẩu và các phiên đăng nhập của bạn."
        breadcrumbs={[{ label: "Tổng quan", to: "/" }, { label: "Cài đặt" }]}
      />

      <Tabs
        value={activeTab}
        onValueChange={setTab}
        ariaLabel="Cài đặt tài khoản"
        items={[
          {
            value: "account",
            label: "Tài khoản",
            icon: <UserRound className="size-4" strokeWidth={1.8} aria-hidden />,
          },
          {
            value: "security",
            label: "Bảo mật",
            icon: <KeyRound className="size-4" strokeWidth={1.8} aria-hidden />,
          },
          {
            value: "sessions",
            label: "Phiên đăng nhập",
            icon: (
              <MonitorSmartphone className="size-4" strokeWidth={1.8} aria-hidden />
            ),
          },
          {
            value: "danger",
            label: "Xóa tài khoản",
            icon: <TriangleAlert className="size-4" strokeWidth={1.8} aria-hidden />,
          },
        ]}
      />

      {user === null ? (
        <PageSkeleton showMetrics={false} />
      ) : activeTab === "account" ? (
        <AccountTab />
      ) : activeTab === "security" ? (
        <SecurityTab />
      ) : activeTab === "sessions" ? (
        <SessionsTab />
      ) : (
        <DangerTab
          onDeleted={async () => {
            await session.logout();
            navigate("/login", { replace: true });
          }}
        />
      )}
    </div>
  );
}

function SectionCard({
  title,
  description,
  children,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <section className="surface-panel">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          {description !== undefined ? (
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {actions}
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

function AccountTab() {
  const session = useSession();
  const queryClient = useQueryClient();
  const user = session.user;
  const { crop: cropImage, dialog: cropDialog } = useImageCrop();

  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarViewerOpen, setAvatarViewerOpen] = useState(false);
  const [deleteAvatarConfirmOpen, setDeleteAvatarConfirmOpen] = useState(false);
  const [contactDialog, setContactDialog] = useState<ContactChannel | null>(null);

  const nameForm = useForm<{ fullName: string }>({
    defaultValues: { fullName: user?.fullName ?? "" },
    mode: "onTouched",
  });

  useEffect(() => {
    nameForm.reset({ fullName: user?.fullName ?? "" });
  }, [user?.fullName, nameForm]);

  const nameMutation = useMutation({
    mutationFn: (fullName: string) => meApi.updateMe({ fullName }),
    onSuccess: async () => {
      toast.success("Đã cập nhật họ tên.");
      await session.refetch();
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(
          error,
          "Không thể cập nhật họ tên. Vui lòng thử lại.",
          "Không thể cập nhật họ tên vì thông tin tài khoản vừa thay đổi ở nơi khác. Vui lòng tải lại trang và thử lại.",
        ),
      );
    },
  });

  const avatarMutation = useMutation({
    mutationFn: (mediaId: number) => meApi.attachAvatar(mediaId),
    onSuccess: async () => {
      toast.success("Đã cập nhật ảnh đại diện.");
      await session.refetch();
    },
  });

  const deleteAvatarMutation = useMutation({
    mutationFn: () => meApi.deleteAvatar(),
    onSuccess: async () => {
      toast.success("Đã xoá ảnh đại diện.");
      await session.refetch();
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(
          error,
          "Không thể xóa ảnh đại diện. Vui lòng thử lại.",
          "Không thể xóa ảnh đại diện vì thông tin tài khoản vừa thay đổi ở nơi khác. Vui lòng tải lại trang và thử lại.",
        ),
      );
    },
  });

  if (user === null) return null;

  const avatarUrl =
    user.avatar !== null && user.avatar.trim() !== "" ? user.avatar : null;

  const handleAvatarSubmit = async (file: File | undefined) => {
    if (file === undefined || avatarBusy) return;
    setAvatarError(null);

    if (!file.type.startsWith("image/")) {
      setAvatarError("Vui lòng chọn ảnh PNG, JPG hoặc WEBP.");
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setAvatarError("Ảnh đại diện cần nhỏ hơn 10MB.");
      return;
    }

    setAvatarBusy(true);
    try {
      const cropped = await cropImage(file, "avatar");
      if (cropped === null) return;
      const uploaded = await uploadApi.upload("avatar", cropped);
      await avatarMutation.mutateAsync(uploaded.mediaId);
    } catch (error) {
      const message = getErrorMessage(
        error,
        "Không thể cập nhật ảnh đại diện. Vui lòng thử lại.",
        "Không thể cập nhật ảnh đại diện vì thông tin tài khoản vừa thay đổi ở nơi khác. Vui lòng tải lại trang và thử lại.",
      );
      setAvatarError(message);
      toast.error(message);
    } finally {
      setAvatarBusy(false);
      if (avatarInputRef.current !== null) avatarInputRef.current.value = "";
    }
  };

  const handleNameSubmit = nameForm.handleSubmit((values) => {
    nameMutation.mutate(values.fullName.trim());
  });

  return (
    <div className="space-y-5">
      <SectionCard
        title="Thông tin cá nhân"
        description="Ảnh đại diện và họ tên hiển thị với người thuê."
      >
        <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:items-start">
          <div className="flex flex-col items-center gap-3">
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              disabled={avatarBusy}
              onChange={(event) => {
                void handleAvatarSubmit(event.target.files?.[0]);
              }}
            />
            <button
              type="button"
              disabled={avatarUrl === null || avatarBusy}
              aria-label={avatarUrl === null ? "Chưa có ảnh đại diện" : "Xem ảnh đại diện"}
              title={avatarUrl === null ? undefined : "Nhấn để xem ảnh lớn"}
              onClick={() => {
                if (avatarUrl !== null) setAvatarViewerOpen(true);
              }}
              className="group relative grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-primary/10 text-xl font-semibold text-primary outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring enabled:cursor-zoom-in"
            >
              {avatarUrl !== null ? (
                <img
                  src={avatarUrl}
                  alt={user.fullName}
                  className="size-full object-cover"
                />
              ) : (
                getInitials(user.fullName)
              )}
              {avatarBusy ? (
                <span className="absolute inset-0 grid place-items-center bg-background/60">
                  <Loader2 className="size-5 animate-spin text-foreground" aria-hidden />
                </span>
              ) : null}
            </button>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={avatarBusy}
                loading={avatarBusy}
                onClick={() => avatarInputRef.current?.click()}
                leftIcon={<Camera className="size-3.5" strokeWidth={1.9} aria-hidden />}
              >
                Đổi ảnh
              </Button>
              {avatarUrl !== null ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive hover:bg-destructive/10"
                  disabled={avatarBusy}
                  loading={deleteAvatarMutation.isPending}
                  onClick={() => setDeleteAvatarConfirmOpen(true)}
                  leftIcon={<Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden />}
                >
                  Xoá ảnh
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              PNG, JPG hoặc WEBP, tối đa 10MB.
            </p>
            {avatarError !== null ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {avatarError}
              </p>
            ) : null}
          </div>

          <form
            className="space-y-3 sm:max-w-sm"
            onSubmit={handleNameSubmit}
            noValidate
          >
            <TextField
              label="Họ và tên"
              required
              autoComplete="name"
              error={nameForm.formState.errors.fullName?.message}
              {...nameForm.register("fullName")}
            />
            <Button
              type="submit"
              loading={nameMutation.isPending}
              disabled={!nameForm.formState.isDirty}
            >
              Lưu họ tên
            </Button>
          </form>
        </div>
      </SectionCard>

      <SectionCard
        title="Thông tin liên hệ"
        description="Số điện thoại và email dùng để đăng nhập và nhận thông báo quan trọng."
      >
        <div className="divide-y divide-border">
          <ContactRow
            icon={<Smartphone className="size-4" strokeWidth={1.8} aria-hidden />}
            label="Số điện thoại"
            value={user.phone}
            verified={user.phoneVerifiedAt !== null}
            {...(isSmsOtpEnabled ? { onAction: () => setContactDialog("sms") } : {})}
          />
          <ContactRow
            icon={<Mail className="size-4" strokeWidth={1.8} aria-hidden />}
            label="Email"
            value={user.email}
            verified={user.emailVerifiedAt !== null && user.email !== null}
            onAction={() => setContactDialog("email")}
          />
        </div>
      </SectionCard>

      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
        Thay đổi số điện thoại hoặc email cần xác thực OTP và mật khẩu hiện tại. Mọi thay
        đổi được ghi vào nhật ký hoạt động.
      </p>

      {contactDialog !== null ? (
        <ContactChangeDialog
          open
          onOpenChange={(open) => {
            if (!open) setContactDialog(null);
          }}
          channel={contactDialog}
          currentValue={contactDialog === "sms" ? user.phone : user.email}
          verified={
            contactDialog === "sms"
              ? user.phoneVerifiedAt !== null
              : user.emailVerifiedAt !== null
          }
          onCompleted={async () => {
            await session.refetch();
            await queryClient.invalidateQueries({
              queryKey: queryKeys.profile(user.id),
            });
          }}
        />
      ) : null}

      {cropDialog}
      <ImageViewer
        open={avatarViewerOpen}
        onOpenChange={setAvatarViewerOpen}
        images={
          avatarUrl !== null
            ? [{ url: avatarUrl, alt: `Ảnh đại diện của ${user.fullName}` }]
            : []
        }
      />
      <ConfirmDialog
        open={deleteAvatarConfirmOpen}
        onOpenChange={setDeleteAvatarConfirmOpen}
        variant="destructive"
        title="Xoá ảnh đại diện?"
        description="Ảnh đại diện hiện tại sẽ bị gỡ khỏi tài khoản của bạn."
        confirmLabel="Xoá ảnh"
        loading={deleteAvatarMutation.isPending}
        onConfirm={async () => {
          try {
            await deleteAvatarMutation.mutateAsync();
            setDeleteAvatarConfirmOpen(false);
          } catch {
            setDeleteAvatarConfirmOpen(false);
          }
        }}
      />
    </div>
  );
}

function ContactRow({
  icon,
  label,
  value,
  verified,
  onAction,
}: {
  icon: ReactNode;
  label: string;
  value: string | null;
  verified: boolean;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
          {icon}
        </span>
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="truncate text-sm font-medium text-foreground">
            {value ?? "Chưa cập nhật"}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {verified ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-status-green-bg px-2 py-0.5 text-[11px] font-medium text-status-green-fg">
            <CheckCircle2 className="size-3" strokeWidth={2.2} aria-hidden />
            Đã xác minh
          </span>
        ) : (
          <span className="rounded-full bg-status-yellow-bg px-2 py-0.5 text-[11px] font-medium text-status-yellow-fg">
            Chưa xác minh
          </span>
        )}
        {onAction !== undefined ? (
          <Button variant="outline" size="sm" onClick={onAction}>
            {verified ? "Thay đổi" : "Xác minh"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function SecurityTab() {
  const session = useSession();
  const navigate = useNavigate();
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);

  const passwordForm = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: "",
    },
    mode: "onTouched",
  });

  const changePasswordMutation = useMutation({
    mutationFn: (values: ChangePasswordInput) =>
      accountAuthApi.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        confirmNewPassword: values.confirmNewPassword,
      }),
    onSuccess: async () => {
      toast.success("Đã đổi mật khẩu. Vui lòng đăng nhập lại.");
      await session.logout();
      navigate("/login", { replace: true });
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(
          error,
          "Không thể đổi mật khẩu. Vui lòng kiểm tra lại mật khẩu hiện tại và thử lại.",
          "Không thể đổi mật khẩu vì phiên hoặc thông tin tài khoản vừa thay đổi ở nơi khác. Vui lòng tải lại trang và thử lại.",
        ),
      );
    },
  });

  const logoutAllMutation = useMutation({
    mutationFn: () => accountAuthApi.logoutAll(),
    onSuccess: async (result) => {
      toast.success(`Đã đăng xuất ${result.revokedSessions} phiên.`);
      await session.logout();
      navigate("/login", { replace: true });
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(
          error,
          "Không thể đăng xuất khỏi mọi thiết bị. Vui lòng thử lại.",
          "Không thể đăng xuất khỏi mọi thiết bị vì phiên đăng nhập vừa thay đổi ở nơi khác. Vui lòng tải lại trang và thử lại.",
        ),
      );
    },
  });

  const newPassword = passwordForm.watch("newPassword");
  const { errors } = passwordForm.formState;

  return (
    <div className="space-y-5">
      <SectionCard
        title="Đổi mật khẩu"
        description="Sau khi đổi, tất cả phiên đăng nhập sẽ bị đăng xuất để bảo vệ tài khoản."
      >
        <form
          className="max-w-md space-y-3"
          onSubmit={passwordForm.handleSubmit((values) =>
            changePasswordMutation.mutate(values),
          )}
          noValidate
        >
          <TextField
            label="Mật khẩu hiện tại"
            required
            type="password"
            autoComplete="current-password"
            error={errors.currentPassword?.message}
            {...passwordForm.register("currentPassword")}
          />
          <div className="space-y-2">
            <TextField
              label="Mật khẩu mới"
              required
              type="password"
              autoComplete="new-password"
              error={errors.newPassword?.message}
              {...passwordForm.register("newPassword")}
            />
            <PasswordStrength value={newPassword ?? ""} />
          </div>
          <TextField
            label="Xác nhận mật khẩu mới"
            required
            type="password"
            autoComplete="new-password"
            error={errors.confirmNewPassword?.message}
            {...passwordForm.register("confirmNewPassword")}
          />
          <Button type="submit" loading={changePasswordMutation.isPending}>
            Cập nhật mật khẩu
          </Button>
        </form>
      </SectionCard>

      <SectionCard
        title="Phiên đăng nhập"
        description="Đăng xuất khỏi tất cả thiết bị nếu bạn nghi ngờ tài khoản bị truy cập trái phép."
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Thao tác này thu hồi mọi phiên, bao gồm thiết bị đang dùng.
          </p>
          <Button
            variant="outline"
            onClick={() => setLogoutAllOpen(true)}
            leftIcon={<LogOut className="size-4" strokeWidth={1.9} aria-hidden />}
          >
            Đăng xuất mọi thiết bị
          </Button>
        </div>
      </SectionCard>

      <ConfirmDialog
        open={logoutAllOpen}
        onOpenChange={setLogoutAllOpen}
        title="Đăng xuất khỏi mọi thiết bị?"
        description="Bạn sẽ cần đăng nhập lại trên tất cả thiết bị, kể cả thiết bị này."
        confirmLabel="Đăng xuất tất cả"
        loading={logoutAllMutation.isPending}
        onConfirm={async () => {
          await logoutAllMutation.mutateAsync();
        }}
      />
    </div>
  );
}

function SessionsTab() {
  const session = useSession();
  const queryClient = useQueryClient();
  const userId = session.user?.id ?? null;
  const [revokeTarget, setRevokeTarget] = useState<SessionInfo | null>(null);

  const sessionsQuery = useQuery({
    queryKey: queryKeys.sessions(userId),
    queryFn: () => meApi.listSessions(),
    enabled: userId !== null,
  });

  const revokeMutation = useMutation({
    mutationFn: (sessionId: number) => meApi.revokeSession(sessionId),
    onSuccess: async () => {
      toast.success("Đã thu hồi phiên đăng nhập.");
      setRevokeTarget(null);
      await queryClient.invalidateQueries({
        queryKey: queryKeys.sessions(userId),
      });
    },
    onError: (error) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.sessions(userId),
      });
      toast.error(
        getErrorMessage(
          error,
          "Không thể thu hồi phiên đăng nhập. Vui lòng thử lại.",
          "Không thể thu hồi phiên đăng nhập vì phiên vừa được thay đổi ở nơi khác. Danh sách phiên đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  if (sessionsQuery.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  if (sessionsQuery.error !== null) {
    return (
      <ErrorBlock
        error={sessionsQuery.error}
        title="Không tải được danh sách phiên đăng nhập"
        onRetry={() => void sessionsQuery.refetch()}
      />
    );
  }

  const sessions = [...(sessionsQuery.data?.sessions ?? [])].sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    return b.id - a.id;
  });

  return (
    <SectionCard
      title="Thiết bị đang đăng nhập"
      description="Kiểm tra và thu hồi các phiên bạn không nhận ra."
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => void sessionsQuery.refetch()}
          disabled={sessionsQuery.isFetching}
          leftIcon={
            <RefreshCw
              className={sessionsQuery.isFetching ? "size-3.5 animate-spin" : "size-3.5"}
              strokeWidth={1.9}
              aria-hidden
            />
          }
        >
          Làm mới
        </Button>
      }
    >
      {sessions.length === 0 ? (
        <EmptyState
          compact
          icon={<MonitorSmartphone className="size-4" strokeWidth={1.8} />}
          title="Không có phiên đăng nhập"
        />
      ) : (
        <ul className="divide-y divide-border">
          {sessions.map((item) => {
            const parsed = parseUserAgent(item.userAgent);
            return (
              <li
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <Laptop className="size-4" strokeWidth={1.8} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-medium text-foreground">
                        {parsed.label}
                      </p>
                      {item.isCurrent ? (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                          Thiết bị này
                        </span>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {item.ipAddress ?? "Không rõ IP"} · Hoạt động{" "}
                      {item.lastUsedAt !== null
                        ? formatRelative(item.lastUsedAt)
                        : "chưa ghi nhận"}
                    </p>
                    <p className="text-[11px] text-muted-foreground/80">
                      Đăng nhập {formatDateTimeValue(item.createdAt)}
                    </p>
                  </div>
                </div>

                {!item.isCurrent ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10"
                    onClick={() => setRevokeTarget(item)}
                    leftIcon={<LogOut className="size-3.5" strokeWidth={1.9} aria-hidden />}
                  >
                    Thu hồi
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={revokeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRevokeTarget(null);
        }}
        variant="destructive"
        title="Thu hồi phiên đăng nhập?"
        description="Thiết bị này sẽ bị đăng xuất ngay lập tức."
        confirmLabel="Thu hồi"
        loading={revokeMutation.isPending}
        onConfirm={async () => {
          if (revokeTarget !== null) {
            await revokeMutation.mutateAsync(revokeTarget.id);
          }
        }}
      />
    </SectionCard>
  );
}

function DangerTab({ onDeleted }: { onDeleted: () => Promise<void> }) {
  const [password, setPassword] = useState("");
  const [confirmText, setConfirmText] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deleteMutation = useMutation({
    mutationFn: () => meApi.deleteMe(password),
    onSuccess: async () => {
      await onDeleted();
    },
    onError: (mutationError) => {
      const message = getErrorMessage(
        mutationError,
        "Không thể xóa tài khoản. Vui lòng kiểm tra lại mật khẩu.",
        "Không thể xóa tài khoản vì tài khoản vừa được thay đổi ở nơi khác. Vui lòng tải lại trang và thử lại.",
      );
      setError(message);
      toast.error(message);
    },
  });

  const canDelete = password.trim() !== "" && confirmText === "XÓA";

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-destructive/30 bg-destructive/[0.04] p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-destructive/10 text-destructive">
            <TriangleAlert className="size-4" strokeWidth={2} aria-hidden />
          </span>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground">Xóa tài khoản</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Tài khoản sẽ bị vô hiệu hóa và bạn sẽ đăng xuất khỏi mọi thiết bị. Hành động
              này không thể hoàn tác. Hãy chắc chắn bạn đã xử lý xong các hợp đồng và khoản
              thanh toán còn lại.
            </p>
          </div>
        </div>
      </div>

      <SectionCard
        title="Xác nhận xóa tài khoản"
        description="Nhập mật khẩu hiện tại và gõ chính xác XÓA để bật nút xóa."
      >
        <div className="max-w-md space-y-3">
          <TextField
            label="Mật khẩu hiện tại"
            required
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => {
              setPassword(event.target.value);
              setError(null);
            }}
            error={error ?? undefined}
          />
          <TextField
            label="Gõ XÓA để xác nhận"
            required
            placeholder="XÓA"
            autoComplete="off"
            value={confirmText}
            onChange={(event) => setConfirmText(event.target.value)}
          />
          <Button
            variant="destructive"
            disabled={!canDelete}
            onClick={() => {
              setError(null);
              setOpen(true);
            }}
            leftIcon={<Trash2 className="size-4" strokeWidth={1.9} aria-hidden />}
          >
            Xóa tài khoản vĩnh viễn
          </Button>
        </div>
      </SectionCard>

      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          if (!deleteMutation.isPending) setOpen(next);
        }}
        variant="destructive"
        title="Xóa tài khoản vĩnh viễn?"
        description="Bạn sẽ bị đăng xuất ngay lập tức và không thể đăng nhập lại bằng tài khoản này."
        confirmLabel="Xóa tài khoản"
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          await deleteMutation.mutateAsync();
        }}
      />
    </div>
  );
}
