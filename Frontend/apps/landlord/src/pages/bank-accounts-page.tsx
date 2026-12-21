import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BankAccount, SendOtpResult } from "@repo/types";
import { Button, ConfirmDialog, EmptyState, toast } from "@repo/ui";
import { useSession } from "@repo/ui/vite";
import {
  AlertTriangle,
  ArrowRight,
  CreditCard,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  BankAccountCard,
} from "../components/bank/bank-account-card";
import {
  BankAccountFormDialog,
  type BankAccountDraft,
} from "../components/bank/bank-account-form-dialog";
import { OtpDialog } from "../components/account/otp-dialog";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { usePermissions } from "@repo/ui/vite";
import {
  getActionErrorMessage,
  isConflictError,
} from "../lib/errors";
import { PERMISSION_CODES } from "@repo/types";
import { queryKeys } from "../lib/query-keys";
import { cn } from "../lib/cn";
import { landlordAccountApi } from "../lib/account-api";

type PendingAction =
  | { kind: "create"; draft: BankAccountDraft }
  | { kind: "update"; accountId: number; draft: BankAccountDraft }
  | { kind: "default"; accountId: number }
  | { kind: "deactivate"; accountId: number };

interface OtpChallenge extends SendOtpResult {
  sentAt: number;
}

const byDefaultFirst = (a: BankAccount, b: BankAccount): number => {
  if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
  if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
  return b.id - a.id;
};

export function BankAccountsPage() {
  const session = useSession();
  const permissions = usePermissions();
  const queryClient = useQueryClient();
  const userId = session.user?.id ?? null;

  const canView =
    permissions.has(PERMISSION_CODES.ACCOUNTS_VIEW) ||
    permissions.has(PERMISSION_CODES.ACCOUNTS_UPDATE);
  const canManage = permissions.has(PERMISSION_CODES.ACCOUNTS_UPDATE);

  const accountsQuery = useQuery({
    queryKey: queryKeys.bankAccounts(userId),
    queryFn: () => landlordAccountApi.listBankAccounts(),
    enabled: session.status === "authenticated" && userId !== null && canView,
  });

  const profileQuery = useQuery({
    queryKey: queryKeys.profile(userId),
    queryFn: () => landlordAccountApi.getProfile(),
    enabled: session.status === "authenticated" && userId !== null && canView,
  });

  const [formOpen, setFormOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [challenge, setChallenge] = useState<OtpChallenge | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [requestingOtp, setRequestingOtp] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<BankAccount | null>(null);

  const resetFlow = () => {
    setChallenge(null);
    setPending(null);
    setOtpError(null);
  };

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.bankAccounts(userId) });
  };

  const reportActionError = (error: unknown, action: string) => {
    if (isConflictError(error)) void invalidate();
    const message = getActionErrorMessage(
      error,
      action,
      "danh sách tài khoản ngân hàng",
    );
    setOtpError(message);
    toast.error(message);
  };

  const requestOtp = async (next: PendingAction) => {
    setRequestingOtp(true);
    setOtpError(null);
    try {
      const result = await landlordAccountApi.requestBankAccountChangeOtp();
      setPending(next);
      setChallenge({ ...result, sentAt: Date.now() });
      setFormOpen(false);
      setEditingAccount(null);
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể gửi mã xác thực thay đổi tài khoản ngân hàng",
          "thông tin tài khoản ngân hàng",
        ),
      );
    } finally {
      setRequestingOtp(false);
    }
  };

  const createMutation = useMutation({
    mutationFn: ({ draft, code }: { draft: BankAccountDraft; code: string }) =>
      landlordAccountApi.createBankAccount({
        otpCode: code,
        bankName: draft.bankName,
        bankBin: draft.bankBin,
        accountNumber: draft.accountNumber,
        accountHolder: draft.accountHolder,
        qrCodeMediaId: draft.qrCodeMediaId,
        isDefault: draft.isDefault,
      }),
    onSuccess: async () => {
      toast.success("Đã thêm tài khoản ngân hàng.");
      resetFlow();
      await invalidate();
    },
    onError: (error) =>
      reportActionError(error, "Không thể thêm tài khoản ngân hàng"),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      accountId,
      draft,
      code,
    }: {
      accountId: number;
      draft: BankAccountDraft;
      code: string;
    }) =>
      landlordAccountApi.updateBankAccount(accountId, {
        otpCode: code,
        bankName: draft.bankName,
        bankBin: draft.bankBin,
        accountNumber: draft.accountNumber,
        accountHolder: draft.accountHolder,
        qrCodeMediaId: draft.qrCodeMediaId,
      }),
    onSuccess: async () => {
      toast.success("Đã cập nhật tài khoản ngân hàng.");
      resetFlow();
      await invalidate();
    },
    onError: (error) =>
      reportActionError(error, "Không thể cập nhật tài khoản ngân hàng"),
  });

  const defaultMutation = useMutation({
    mutationFn: ({ accountId, code }: { accountId: number; code: string }) =>
      landlordAccountApi.setDefaultBankAccount(accountId, code),
    onSuccess: async () => {
      toast.success("Đã đặt tài khoản mặc định.");
      resetFlow();
      await invalidate();
    },
    onError: (error) =>
      reportActionError(error, "Không thể đặt tài khoản ngân hàng mặc định"),
  });

  const deactivateMutation = useMutation({
    mutationFn: ({ accountId, code }: { accountId: number; code: string }) =>
      landlordAccountApi.deactivateBankAccount(accountId, code),
    onSuccess: async () => {
      toast.success("Đã ngừng sử dụng tài khoản.");
      resetFlow();
      await invalidate();
    },
    onError: (error) =>
      reportActionError(error, "Không thể ngừng sử dụng tài khoản ngân hàng"),
  });

  const submitting =
    createMutation.isPending ||
    updateMutation.isPending ||
    defaultMutation.isPending ||
    deactivateMutation.isPending;

  const handleConfirmOtp = (code: string) => {
    if (pending === null) return;
    setOtpError(null);

    switch (pending.kind) {
      case "create":
        createMutation.mutate({ draft: pending.draft, code });
        break;
      case "update":
        updateMutation.mutate({
          accountId: pending.accountId,
          draft: pending.draft,
          code,
        });
        break;
      case "default":
        defaultMutation.mutate({ accountId: pending.accountId, code });
        break;
      case "deactivate":
        deactivateMutation.mutate({ accountId: pending.accountId, code });
        break;
    }
  };

  const openCreate = () => {
    setEditingAccount(null);
    setFormOpen(true);
  };

  const openEdit = (account: BankAccount) => {
    setEditingAccount(account);
    setFormOpen(true);
  };

  const handleFormContinue = (draft: BankAccountDraft) => {
    if (editingAccount === null) {
      void requestOtp({ kind: "create", draft });
      return;
    }
    void requestOtp({ kind: "update", accountId: editingAccount.id, draft });
  };

  const handleSetDefault = (account: BankAccount) => {
    void requestOtp({ kind: "default", accountId: account.id });
  };

  const confirmDeactivate = () => {
    const target = deactivateTarget;
    if (target === null || target.isDefault || target.isActive === false) return;
    setDeactivateTarget(null);
    void requestOtp({ kind: "deactivate", accountId: target.id });
  };

  if (!canView && !permissions.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Tài khoản ngân hàng"
          breadcrumbs={[{ label: "Tổng quan", to: "/" }, { label: "Tài khoản ngân hàng" }]}
        />
        <EmptyState
          icon={<ShieldCheck className="size-5" strokeWidth={1.8} />}
          title="Bạn không có quyền truy cập"
          description="Cần quyền accounts:view để xem tài khoản ngân hàng. Liên hệ quản trị viên nếu cần hỗ trợ."
        />
      </div>
    );
  }

  if (permissions.isLoading || accountsQuery.isLoading || profileQuery.isPending) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Tài khoản ngân hàng"
          breadcrumbs={[{ label: "Tổng quan", to: "/" }, { label: "Tài khoản ngân hàng" }]}
        />
        <PageSkeleton showMetrics={false} />
      </div>
    );
  }

  if (accountsQuery.error !== null) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Tài khoản ngân hàng"
          breadcrumbs={[{ label: "Tổng quan", to: "/" }, { label: "Tài khoản ngân hàng" }]}
        />
        <ErrorBlock
          error={accountsQuery.error}
          title="Không tải được tài khoản ngân hàng"
          onRetry={() => void accountsQuery.refetch()}
        />
      </div>
    );
  }

  const accounts = [...(accountsQuery.data?.accounts ?? [])].sort(byDefaultFirst);
  const profile = profileQuery.data?.profile ?? null;
  const kycApproved = profile?.kycStatus === "approved";
  const phoneVerified = Boolean(session.user?.phoneVerifiedAt);
  const eligible = canManage && kycApproved && phoneVerified;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tài khoản ngân hàng"
        description="Thêm tài khoản nhận tiền và ảnh QR để người thuê chuyển khoản nhanh, đúng nội dung."
        breadcrumbs={[{ label: "Tổng quan", to: "/" }, { label: "Tài khoản ngân hàng" }]}
        actions={
          <Button
            onClick={openCreate}
            disabled={!eligible}
            loading={requestingOtp}
            leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
          >
            Thêm tài khoản
          </Button>
        }
      />

      {!eligible ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-status-yellow-bg bg-status-yellow-bg/50 px-4 py-3 text-sm leading-relaxed text-status-yellow-fg">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden />
          <div className="space-y-1">
            <p className="font-medium">Chưa thể thay đổi tài khoản ngân hàng.</p>
            <ul className="list-inside list-disc text-xs">
              {!canManage ? <li>Tài khoản của bạn không có quyền cập nhật.</li> : null}
              {!kycApproved ? (
                <li>
                  Hồ sơ chủ trọ cần được xác minh.{" "}
                  <Link to="/profile" className="font-medium underline underline-offset-2">
                    Xem hồ sơ
                  </Link>
                </li>
              ) : null}
              {!phoneVerified ? (
                <li>
                  Số điện thoại cần được xác minh.{" "}
                  <Link to="/settings" className="font-medium underline underline-offset-2">
                    Xác minh ngay
                  </Link>
                </li>
              ) : null}
            </ul>
          </div>
        </div>
      ) : null}

      {accounts.length === 0 ? (
        <EmptyState
          icon={<CreditCard className="size-5" strokeWidth={1.8} />}
          title="Chưa có tài khoản ngân hàng"
          description="Thêm tài khoản nhận tiền để tạo QR thanh toán cho người thuê."
          action={
            eligible ? (
              <Button
                onClick={openCreate}
                leftIcon={<ArrowRight className="size-4" strokeWidth={2} aria-hidden />}
              >
                Thêm tài khoản đầu tiên
              </Button>
            ) : null
          }
        />
      ) : (
        <div className={cn("grid gap-4 sm:grid-cols-2 xl:grid-cols-3")}>
          {accounts.map((account) => (
            <BankAccountCard
              key={account.id}
              account={account}
              canManage={eligible}
              onEdit={openEdit}
              onSetDefault={handleSetDefault}
              onDeactivate={(target) => setDeactivateTarget(target)}
            />
          ))}
        </div>
      )}

      <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
        Mọi thay đổi tài khoản ngân hàng đều yêu cầu mã OTP gửi tới số điện thoại đã xác
        minh và được ghi vào nhật ký hoạt động.
      </p>

      <BankAccountFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditingAccount(null);
        }}
        account={editingAccount}
        pending={requestingOtp}
        onContinue={handleFormContinue}
      />

      <OtpDialog
        open={challenge !== null && pending !== null}
        onOpenChange={(open) => {
          if (!open) resetFlow();
        }}
        onSubmit={handleConfirmOtp}
        title="Xác thực thay đổi tài khoản"
        description="Nhập mã OTP đã gửi tới số điện thoại của bạn để hoàn tất."
        submitLabel="Xác nhận thay đổi"
        pending={submitting}
        error={otpError}
        targetMasked={challenge?.targetMasked ?? null}
        resendAfterSeconds={challenge?.resendAfter ?? 0}
        sentAt={challenge?.sentAt}
        resending={requestingOtp}
        devCode={challenge?.devCode}
        onResend={() => {
          if (pending !== null) void requestOtp(pending);
        }}
      />

      <ConfirmDialog
        open={deactivateTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
        variant="destructive"
        title={
          deactivateTarget?.isDefault === true
            ? "Không thể ngừng tài khoản mặc định"
            : "Ngừng sử dụng tài khoản này?"
        }
        description={
          deactivateTarget !== null
            ? deactivateTarget.isDefault
              ? `Đây là tài khoản mặc định. Hãy đặt một tài khoản khác làm mặc định trước, sau đó mới có thể ngừng sử dụng tài khoản ${deactivateTarget.accountNumberMasked}.`
              : `Tài khoản ${deactivateTarget.accountNumberMasked} sẽ không còn dùng để nhận tiền. Cần xác thực OTP để tiếp tục.`
            : undefined
        }
        confirmLabel="Ngừng sử dụng"
        confirmDisabled={
          deactivateTarget === null || deactivateTarget.isDefault
        }
        onConfirm={confirmDeactivate}
      />
    </div>
  );
}
