import type {
  LandlordApplicationInput,
  UpsertIdentityInput,
} from "@repo/api-client";
import { useSession } from "@repo/ui/vite";
import { ConfirmDialog, toast } from "@repo/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Check,
  Circle,
  CreditCard,
  Landmark,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { IdentityCard } from "../components/profile/identity-card";
import { KycStatusCard } from "../components/profile/kyc-status-card";
import {
  LandlordInfoCard,
  type LandlordInfoValues,
} from "../components/profile/landlord-info-card";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { usePermissions } from "@repo/ui/vite";
import { landlordAccountApi } from "../lib/account-api";
import { cn } from "../lib/cn";
import { getActionErrorMessage, getFieldErrors } from "../lib/errors";
import { PERMISSION_CODES } from "@repo/types";
import { queryKeys } from "../lib/query-keys";

const sameProfileValues = (
  current: { displayName: string | null; taxCode: string | null },
  next: LandlordInfoValues,
): boolean =>
  (current.displayName ?? "") === next.displayName &&
  (current.taxCode ?? "") === (next.taxCode ?? "");

export function ProfilePage() {
  const session = useSession();
  const queryClient = useQueryClient();
  const userId = session.user?.id ?? null;
  const canLoad = session.status === "authenticated" && userId !== null;

  const { has, isLoading: permissionsLoading } = usePermissions();
  const canView = has(PERMISSION_CODES.ACCOUNTS_VIEW);
  const canUpdate = has(PERMISSION_CODES.ACCOUNTS_UPDATE);

  const profileQuery = useQuery({
    queryKey: queryKeys.profile(userId),
    queryFn: () => landlordAccountApi.getProfile(),
    enabled: canLoad,
    staleTime: 60_000,
  });

  const identityQuery = useQuery({
    queryKey: queryKeys.identity(userId),
    queryFn: () => landlordAccountApi.getIdentity(),
    enabled: canLoad,
    staleTime: 60_000,
  });

  const profile = profileQuery.data?.profile ?? null;
  const identity = identityQuery.data?.identity ?? null;
  const identityComplete = identity?.isComplete === true;
  const phoneVerified = Boolean(session.user?.phoneVerifiedAt);
  const applicationBlocked = !identityComplete || !phoneVerified;

  const [identityEditing, setIdentityEditing] = useState(false);
  const identityInitialised = useRef(false);

  useEffect(() => {
    const loaded = identityQuery.data?.identity;
    if (loaded === undefined || identityInitialised.current) return;
    identityInitialised.current = true;
    setIdentityEditing(!loaded.isComplete);
  }, [identityQuery.data]);

  const refreshProfile = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.profile(userId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.identity(userId) });
  };

  const submitApplication = useMutation({
    mutationFn: (input: LandlordApplicationInput) =>
      landlordAccountApi.submitApplication(input),
    onSuccess: () => {
      refreshProfile();
      toast.success("Đã gửi hồ sơ chủ trọ. Hồ sơ đang chờ quản trị viên duyệt.");
    },
    onError: (error) => {
      refreshProfile();
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể gửi hồ sơ chủ trọ",
          "trạng thái hồ sơ chủ trọ",
        ),
      );
    },
  });

  const updateProfile = useMutation({
    mutationFn: (input: LandlordInfoValues) =>
      landlordAccountApi.updateProfile({
        displayName: input.displayName,
        taxCode: input.taxCode,
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(queryKeys.profile(userId), result);
      toast.success("Đã cập nhật thông tin chủ trọ.");
    },
    onError: (error) => {
      refreshProfile();
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể cập nhật thông tin chủ trọ",
          "hồ sơ chủ trọ",
        ),
      );
    },
  });

  const saveIdentity = useMutation({
    mutationFn: (input: UpsertIdentityInput) =>
      landlordAccountApi.updateIdentity(input),
    onSuccess: () => {
      refreshProfile();
      setIdentityEditing(false);
      toast.success("Đã lưu thông tin xác minh danh tính.");
    },
    onError: (error) => {
      refreshProfile();
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể lưu thông tin xác minh danh tính",
          "hồ sơ định danh",
        ),
      );
    },
  });

  const [confirmProfileUpdate, setConfirmProfileUpdate] =
    useState<LandlordInfoValues | null>(null);

  const handleInfoSave = (values: LandlordInfoValues) => {
    updateProfile.reset();
    submitApplication.reset();

    if (profile === null) {
      if (!identityComplete) {
        toast.error("Vui lòng hoàn tất xác minh danh tính (CCCD) trước khi gửi hồ sơ.");
        return;
      }

      if (!phoneVerified) {
        toast.error("Vui lòng xác minh số điện thoại trước khi gửi hồ sơ.");
        return;
      }

      submitApplication.mutate({
        displayName: values.displayName,
        taxCode: values.taxCode,
      });
      return;
    }

    if (sameProfileValues(profile, values)) {
      toast.info("Thông tin không có thay đổi.");
      return;
    }

    if (profile.kycStatus === "approved") {
      setConfirmProfileUpdate(values);
      return;
    }

    updateProfile.mutate(values);
  };

  const handleReapply = () => {
    submitApplication.reset();

    if (!identityComplete) {
      toast.error("Vui lòng hoàn tất xác minh danh tính (CCCD) trước khi nộp lại hồ sơ.");
      return;
    }
    if (!phoneVerified) {
      toast.error("Vui lòng xác minh số điện thoại trước khi nộp lại hồ sơ.");
      return;
    }

    submitApplication.mutate({
      displayName: profile?.displayName ?? session.user?.fullName ?? undefined,
      taxCode: profile?.taxCode ?? null,
    });
  };

  const handleSaveIdentity = (input: UpsertIdentityInput) => {
    saveIdentity.reset();
    saveIdentity.mutate(input);
  };

  if (!permissionsLoading && !canView) {
    return (
      <div className="surface-panel px-5 py-10 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-muted text-muted-foreground">
          <ShieldCheck className="size-5" strokeWidth={1.8} aria-hidden />
        </span>
        <h1 className="mt-3 text-base font-semibold text-foreground">
          Không có quyền truy cập
        </h1>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
          Tài khoản của bạn không có quyền xem hồ sơ chủ trọ. Vui lòng liên hệ quản trị
          viên nếu cần hỗ trợ.
        </p>
      </div>
    );
  }

  if (permissionsLoading || profileQuery.isPending || identityQuery.isPending) {
    return <PageSkeleton showMetrics={false} />;
  }

  if (profileQuery.isError) {
    return (
      <ErrorBlock
        error={profileQuery.error}
        title="Không tải được hồ sơ chủ trọ"
        onRetry={() => {
          void profileQuery.refetch();
        }}
        retrying={profileQuery.isFetching}
      />
    );
  }

  const infoError =
    updateProfile.error ?? submitApplication.error ?? null;
  const infoErrorMessage =
    infoError === null
      ? null
      : getActionErrorMessage(
          infoError,
          updateProfile.error !== null
            ? "Không thể cập nhật thông tin chủ trọ"
            : "Không thể gửi hồ sơ chủ trọ",
          "hồ sơ chủ trọ",
        );
  const identityErrorMessage =
    saveIdentity.error === null
      ? null
      : getActionErrorMessage(
          saveIdentity.error,
          "Không thể lưu thông tin xác minh danh tính",
          "hồ sơ định danh",
        );
  const infoFieldErrors = getFieldErrors(infoError);
  const identityFieldErrors = getFieldErrors(saveIdentity.error);

  const lockedReason =
    profile?.kycStatus === "approved"
      ? "approved"
      : profile?.kycStatus === "suspended"
        ? "suspended"
        : null;

  const canEditIdentity = canUpdate && lockedReason === null;

  const checklist = [
    {
      label: "Họ tên đã cập nhật",
      done: (session.user?.fullName ?? "").trim().length >= 2,
    },
    { label: "Số CCCD", done: identity !== null && identity.idCardNumberMasked !== null },
    {
      label: "Ảnh mặt trước CCCD",
      done: identity !== null && identity.idCardFrontMediaId !== null,
    },
    {
      label: "Ảnh mặt sau CCCD",
      done: identity !== null && identity.idCardBackMediaId !== null,
    },
    { label: "Số điện thoại đã xác minh", done: phoneVerified },
    { label: "Hồ sơ chủ trọ đã gửi", done: profile !== null },
  ];
  const doneCount = checklist.filter((item) => item.done).length;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[{ label: "Tài khoản" }, { label: "Hồ sơ chủ trọ" }]}
        title="Hồ sơ chủ trọ"
        description="Hoàn thiện thông tin và xác minh danh tính để mở khóa tạo nhà, đăng tin và nhận thanh toán."
      />

      <KycStatusCard
        kycStatus={profile?.kycStatus ?? null}
        rejectReason={profile?.rejectReason ?? null}
        reviewedAt={profile?.reviewedAt ?? null}
        identityComplete={identityComplete}
        hasProfile={profile !== null}
        canResubmit={
          canUpdate && identityComplete && phoneVerified && profile?.kycStatus === "rejected"
        }
        resubmitting={submitApplication.isPending}
        onResubmit={handleReapply}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <LandlordInfoCard
            profile={profile}
            fallbackDisplayName={session.user?.fullName ?? ""}
            canUpdate={canUpdate}
            kycStatus={profile?.kycStatus ?? null}
            saving={updateProfile.isPending || submitApplication.isPending}
            error={infoErrorMessage}
            fieldErrors={infoFieldErrors}
            applicationBlocked={applicationBlocked}
            applicationBlockedHint={
              !applicationBlocked
                ? undefined
                : !identityComplete
                  ? "Hoàn tất xác minh danh tính (CCCD) ở bên dưới để gửi hồ sơ chủ trọ."
                  : "Xác minh số điện thoại trong Cài đặt để gửi hồ sơ chủ trọ."
            }
            onSave={handleInfoSave}
          />

          <IdentityCard
            identity={identity}
            editing={identityEditing}
            canEdit={canEditIdentity}
            canUpdate={canUpdate}
            lockedReason={lockedReason}
            saving={saveIdentity.isPending}
            error={identityErrorMessage}
            fieldErrors={identityFieldErrors}
            onEdit={() => {
              saveIdentity.reset();
              setIdentityEditing(true);
            }}
            onCancel={() => setIdentityEditing(false)}
            onSave={handleSaveIdentity}
          />
        </div>

        <aside className="space-y-4">
          <section className="surface-panel">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <h2 className="text-sm font-semibold text-foreground">
                Mức độ hoàn thiện
              </h2>
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {doneCount}/{checklist.length}
              </span>
            </div>
            <div className="px-4 py-3">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary transition-all"
                  style={{ width: `${(doneCount / checklist.length) * 100}%` }}
                />
              </div>
              <ul className="mt-3 space-y-2">
                {checklist.map((item) => (
                  <li key={item.label} className="flex items-center gap-2 text-sm">
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full",
                        item.done
                          ? "bg-status-green-bg text-status-green-fg"
                          : "bg-muted text-muted-foreground",
                      )}
                      aria-hidden
                    >
                      {item.done ? (
                        <Check className="size-3.5" strokeWidth={2.4} />
                      ) : (
                        <Circle className="size-2.5" />
                      )}
                    </span>
                    <span
                      className={
                        item.done
                          ? "text-muted-foreground line-through decoration-border"
                          : "text-foreground"
                      }
                    >
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          <section className="surface-panel space-y-3 px-4 py-4">
            <h2 className="text-sm font-semibold text-foreground">
              Vì sao cần xác minh?
            </h2>
            <ul className="space-y-2.5 text-xs leading-relaxed text-muted-foreground">
              <li className="flex items-start gap-2">
                <UserRound className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                Hồ sơ đã duyệt giúp người thuê tin tưởng và tăng tỷ lệ liên hệ.
              </li>
              <li className="flex items-start gap-2">
                <Landmark className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                Mở khóa tạo nhà, đăng tin và nhận thanh toán qua tài khoản ngân hàng.
              </li>
              <li className="flex items-start gap-2">
                <CreditCard className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                Ảnh CCCD chỉ dùng để đối chiếu, không hiển thị công khai.
              </li>
              <li className="flex items-start gap-2">
                <Phone className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                Số điện thoại cần xác minh trước khi gửi hồ sơ.
              </li>
            </ul>
            <Link
              to="/bank-accounts"
              className="inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-primary outline-none hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring"
            >
              Quản lý tài khoản nhận tiền
              <ArrowRight className="size-3.5" aria-hidden />
            </Link>
          </section>

          <section className="rounded-2xl border border-border bg-muted/40 px-4 py-3">
            <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
              Ảnh CCCD và thông tin định danh là dữ liệu riêng tư, chỉ bạn và quản trị
              viên có quyền xem. Không chia sẻ mã OTP cho bất kỳ ai.
            </p>
          </section>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmProfileUpdate !== null}
        onOpenChange={(open) => {
          if (!open) setConfirmProfileUpdate(null);
        }}
        title="Cập nhật hồ sơ đã xác minh?"
        description="Thay đổi thông tin chủ trọ sẽ đưa hồ sơ về trạng thái chờ duyệt và tạm ẩn các tin đăng đang công khai cho đến khi được duyệt lại."
        confirmLabel="Vẫn cập nhật"
        loading={updateProfile.isPending}
        onConfirm={() => {
          if (confirmProfileUpdate === null) return;
          updateProfile.mutate(confirmProfileUpdate);
          setConfirmProfileUpdate(null);
        }}
      />
    </div>
  );
}
