import { ApiError } from "@repo/api-client";
import { PERMISSION_CODES, type AdminLandlordDetail } from "@repo/types";
import {
  Avatar,
  Button,
  DateTimeText,
  DetailSection,
  ErrorState,
  ForbiddenState,
  KeyValueList,
  NotFoundState,
  PageHeader,
  StatusBadge,
  Timeline,
  type KeyValueItem,
  type TimelineItem,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { useQuery } from "@tanstack/react-query";
import {
  Ban,
  CheckCircle2,
  ChevronRight,
  Info,
  RotateCcw,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { IdentityMediaPanel } from "../components/landlords/identity-media-panel";
import { LandlordCommissionForm } from "../components/landlords/landlord-commission-form";
import { LandlordDetailSkeleton } from "../components/landlords/landlord-detail-skeleton";
import {
  LandlordKycConfirmDialog,
  type LandlordKycConfirmKind,
} from "../components/landlords/landlord-kyc-confirm-dialog";
import {
  LandlordReasonDialog,
  type LandlordReasonDialogKind,
} from "../components/landlords/landlord-reason-dialog";
import { adminApi } from "../lib/admin-api";
import {
  getLandlordKycErrorCode,
  getMissingIdentityItems,
} from "../lib/landlord-kyc-mutations";
import { adminKeys } from "../lib/query-keys";

const GENDER_LABELS: Record<string, string> = {
  male: "Nam",
  female: "Nữ",
  other: "Khác",
};

function DetailBreadcrumb() {
  return (
    <>
      <Link
        to="/landlord-applications"
        className="transition-colors hover:text-foreground"
      >
        Hồ sơ chủ trọ
      </Link>
      <ChevronRight className="size-3.5" aria-hidden />
      <span className="text-foreground">Chi tiết</span>
    </>
  );
}

const parseLandlordUserId = (value: string | undefined): number | null => {
  if (value === undefined || !/^\d+$/.test(value)) return null;

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

function InvalidLandlordLink() {
  const navigate = useNavigate();

  return (
    <div>
      <PageHeader
        backTo="/landlord-applications"
        breadcrumb={<DetailBreadcrumb />}
        title="Liên kết không hợp lệ"
        description="Không thể xác định hồ sơ chủ trọ cần xem."
      />
      <NotFoundState
        title="Liên kết không hợp lệ"
        message="Mã người dùng không hợp lệ."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/landlord-applications")}
          >
            Về danh sách hồ sơ chủ trọ
          </Button>
        }
      />
    </div>
  );
}

export function LandlordApplicationDetailPage() {
  const { userId: userIdParam } = useParams<{ userId: string }>();
  const validUserId = parseLandlordUserId(userIdParam);

  if (validUserId === null) {
    return <InvalidLandlordLink />;
  }

  return <LandlordApplicationDetailContent key={validUserId} userId={validUserId} />;
}

function LandlordApplicationDetailContent({ userId }: { userId: number }) {
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [reasonDialogKind, setReasonDialogKind] =
    useState<LandlordReasonDialogKind | null>(null);
  const [confirmDialogKind, setConfirmDialogKind] =
    useState<LandlordKycConfirmKind | null>(null);

  const query = useQuery({
    queryKey: adminKeys.landlordApplication(userId),
    queryFn: () => adminApi.getLandlordApplication(userId),
  });

  if (query.isError) {
    const errorStatus =
      query.error instanceof ApiError ? query.error.status : undefined;
    const errorCode = getLandlordKycErrorCode(query.error);
    const isNotFound =
      errorStatus === 404 ||
      errorCode === "LANDLORD_APPLICATION_NOT_FOUND" ||
      errorCode === "USER_NOT_FOUND";
    const isForbidden = errorStatus === 403;

    return (
      <div>
        <PageHeader
          backTo="/landlord-applications"
          breadcrumb={<DetailBreadcrumb />}
          title="Chi tiết hồ sơ chủ trọ"
          description="Không thể tải hồ sơ chủ trọ."
        />
        {isNotFound ? (
          <NotFoundState
            title="Không tìm thấy hồ sơ chủ trọ"
            message="Hồ sơ chủ trọ này không tồn tại hoặc người dùng đã bị xoá."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/landlord-applications")}
              >
                Về danh sách hồ sơ chủ trọ
              </Button>
            }
          />
        ) : isForbidden ? (
          <ForbiddenState
            permission={PERMISSION_CODES.ACCOUNTS_KYC_APPROVE}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/landlord-applications")}
              >
                Về danh sách hồ sơ chủ trọ
              </Button>
            }
          />
        ) : (
          <ErrorState
            title="Không thể tải chi tiết hồ sơ chủ trọ"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        )}
      </div>
    );
  }

  if (query.isPending || query.data === undefined) {
    return <LandlordDetailSkeleton />;
  }

  const detail: AdminLandlordDetail = query.data;
  const { profile, user, identity } = detail;
  const missingIdentityItems = getMissingIdentityItems(identity);
  const displayName = user.fullName === "" ? "Chưa có tên" : user.fullName;

  const canApprove = permissions.has(
    PERMISSION_CODES.ACCOUNTS_KYC_APPROVE,
  );
  const canReject = permissions.has(PERMISSION_CODES.ACCOUNTS_KYC_REJECT);
  const canManageCommission = permissions.has(
    PERMISSION_CODES.SYSTEM_SETTINGS,
  );

  const canEditCommission =
    canManageCommission &&
    (profile.kycStatus === "approved" || profile.kycStatus === "suspended");

  const hasActions =
    (profile.kycStatus === "pending" && (canApprove || canReject)) ||
    (profile.kycStatus === "approved" && canReject) ||
    (profile.kycStatus === "suspended" && canApprove);

  const missingText =
    missingIdentityItems.length > 0
      ? missingIdentityItems.join(", ")
      : "Một số thông tin định danh";

  const identityItems: KeyValueItem[] = [
    { label: "Họ và tên", value: displayName },
    {
      label: "Tên hiển thị",
      value:
        profile.displayName === null || profile.displayName.trim() === "" ? (
          <span className="text-muted-foreground">Chưa đặt</span>
        ) : (
          profile.displayName
        ),
    },
    {
      label: "Mã số thuế",
      value:
        profile.taxCode === null || profile.taxCode.trim() === "" ? (
          <span className="text-muted-foreground">Chưa cung cấp</span>
        ) : (
          <span className="font-mono text-xs">{profile.taxCode}</span>
        ),
    },
    {
      label: "Số CCCD",
      value:
        identity.idCardNumberMasked === null ? (
          <span className="text-muted-foreground">Chưa cung cấp</span>
        ) : (
          identity.idCardNumberMasked
        ),
      mono: identity.idCardNumberMasked !== null,
    },
    {
      label: "Ngày sinh",
      value:
        identity.dateOfBirth === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <DateTimeText value={identity.dateOfBirth} mode="date" />
        ),
    },
    {
      label: "Giới tính",
      value:
        identity.gender === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          (GENDER_LABELS[identity.gender] ?? identity.gender)
        ),
    },
    {
      label: "Quê quán",
      value: identity.hometown ?? (
        <span className="text-muted-foreground">—</span>
      ),
    },
    {
      label: "Địa chỉ thường trú",
      value: identity.permanentAddress ?? (
        <span className="text-muted-foreground">—</span>
      ),
    },
    {
      label: "Ngày cấp",
      value:
        identity.idCardIssuedDate === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <DateTimeText value={identity.idCardIssuedDate} mode="date" />
        ),
    },
    {
      label: "Nơi cấp",
      value: identity.idCardIssuedPlace ?? (
        <span className="text-muted-foreground">—</span>
      ),
    },
  ];

  const statusItems: KeyValueItem[] = [
    {
      label: "Trạng thái KYC",
      value: (
        <StatusBadge domain="landlord_kyc" status={profile.kycStatus} />
      ),
    },
    {
      label: "Người xử lý",
      value:
        profile.reviewedBy === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <Link
            to={`/users/${profile.reviewedBy}`}
            title={profile.reviewer?.fullName ?? `Người dùng #${profile.reviewedBy}`}
            className="rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {profile.reviewer?.fullName ?? `Người dùng #${profile.reviewedBy}`}
          </Link>
        ),
    },
    {
      label: "Xử lý lúc",
      value:
        profile.reviewedAt === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <DateTimeText value={profile.reviewedAt} />
        ),
    },
  ];

  const timelineItems: TimelineItem[] = [
    {
      title: "Gửi hồ sơ",
      time: <DateTimeText value={profile.createdAt} />,
      description: "Chủ trọ đã gửi hồ sơ xác minh danh tính.",
      tone: "info",
    },
    {
      title: identity.isComplete
        ? "Định danh đã đầy đủ"
        : "Hồ sơ định danh chưa đầy đủ",
      time: <DateTimeText value={profile.createdAt} />,
      description: identity.isComplete
        ? "Số CCCD và ảnh hai mặt đã được cung cấp."
        : `Còn thiếu: ${missingText}.`,
      tone: identity.isComplete ? "success" : "warning",
    },
  ];

  if (profile.reviewedAt !== null) {
    const reviewerName =
      profile.reviewedBy === null
        ? null
        : profile.reviewer?.fullName ?? `Người dùng #${profile.reviewedBy}`;
    const withReviewer = (base?: string): string | undefined => {
      const parts = [
        base,
        reviewerName === null ? undefined : `Người xử lý: ${reviewerName}.`,
      ].filter((part): part is string => part !== undefined && part !== "");

      return parts.length === 0 ? undefined : parts.join(" ");
    };

    if (profile.kycStatus === "approved") {
      timelineItems.push({
        title: "Đã duyệt hồ sơ",
        time: <DateTimeText value={profile.reviewedAt} />,
        description: withReviewer(),
        tone: "success",
      });
    } else if (profile.kycStatus === "rejected") {
      timelineItems.push({
        title: "Từ chối hồ sơ",
        time: <DateTimeText value={profile.reviewedAt} />,
        description: withReviewer(
          profile.rejectReason !== null &&
            profile.rejectReason.trim() !== ""
            ? profile.rejectReason
            : "Hồ sơ đã bị từ chối.",
        ),
        tone: "danger",
      });
    } else if (profile.kycStatus === "suspended") {
      timelineItems.push({
        title: "Tạm khóa tài khoản",
        time: <DateTimeText value={profile.reviewedAt} />,
        description: withReviewer(
          profile.rejectReason !== null &&
            profile.rejectReason.trim() !== ""
            ? profile.rejectReason
            : "Tài khoản chủ trọ đã bị tạm khóa.",
        ),
        tone: "warning",
      });
    }
  }

  const rejectReasonText =
    profile.rejectReason !== null && profile.rejectReason.trim() !== ""
      ? profile.rejectReason
      : null;

  return (
    <div className="space-y-5">
      <PageHeader
        backTo="/landlord-applications"
        breadcrumb={<DetailBreadcrumb />}
        title={
          <span className="flex min-w-0 items-center gap-3">
            <Avatar src={null} name={displayName} size="lg" />
            <span className="min-w-0">
              <span className="block truncate">{displayName}</span>
              <span className="mt-0.5 block font-mono text-xs font-normal text-muted-foreground">
                #{user.id}
              </span>
            </span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="landlord_kyc" status={profile.kycStatus} />
            <span>
              Gửi lúc <DateTimeText value={profile.createdAt} />
            </span>
          </span>
        }
        actions={
          hasActions ? (
            <>
              {profile.kycStatus === "pending" && canReject ? (
                <Button
                  variant="outline"
                  size="md"
                  leftIcon={<X className="size-4" aria-hidden />}
                  className="border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/30"
                  onClick={() => setReasonDialogKind("reject")}
                >
                  Từ chối
                </Button>
              ) : null}

              {profile.kycStatus === "pending" && canApprove ? (
                <Button
                  size="md"
                  leftIcon={<CheckCircle2 className="size-4" aria-hidden />}
                  onClick={() => setConfirmDialogKind("approve")}
                >
                  Duyệt hồ sơ
                </Button>
              ) : null}

              {profile.kycStatus === "approved" && canReject ? (
                <Button
                  variant="outline"
                  size="md"
                  leftIcon={<Ban className="size-4" aria-hidden />}
                  className="border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/30"
                  onClick={() => setReasonDialogKind("suspend")}
                >
                  Đình chỉ
                </Button>
              ) : null}

              {profile.kycStatus === "suspended" && canApprove ? (
                <Button
                  size="md"
                  leftIcon={<RotateCcw className="size-4" aria-hidden />}
                  onClick={() => setConfirmDialogKind("reinstate")}
                >
                  Phục hồi
                </Button>
              ) : null}
            </>
          ) : undefined
        }
        className="pb-2"
      />

      {profile.kycStatus === "rejected" ? (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-border bg-status-yellow-bg px-4 py-3 text-xs leading-relaxed text-status-yellow-fg"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="text-sm font-medium">Chủ trọ cần nộp lại hồ sơ</p>
            <p className="mt-0.5 break-words whitespace-pre-wrap">
              Hồ sơ đã bị từ chối
              {rejectReasonText !== null
                ? ` với lý do: ${rejectReasonText}`
                : ""}
              . Chủ trọ cần nộp lại hồ sơ để được xét duyệt lại.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <DetailSection
          title="Thông tin định danh"
          description="Thông tin CCCD do chủ trọ cung cấp; số CCCD đã được che bớt."
        >
          <KeyValueList items={identityItems} />
        </DetailSection>

        <DetailSection
          title="Ảnh CCCD"
          description="Ảnh được tải qua liên kết ký có thời hạn."
        >
          <IdentityMediaPanel
            front={identity.media.front}
            back={identity.media.back}
            isComplete={identity.isComplete}
            missingItems={missingIdentityItems}
            onReload={() => void query.refetch()}
            reloading={query.isFetching}
          />
        </DetailSection>
      </div>

      <DetailSection
        title="Trạng thái & hoa hồng"
        description="Kết quả xét duyệt KYC và tỷ lệ hoa hồng nền tảng của chủ trọ."
      >
        <KeyValueList items={statusItems} />

        <div className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Lý do từ chối / đình chỉ
            </p>
            {rejectReasonText === null ? (
              <p className="mt-1 text-sm text-muted-foreground">—</p>
            ) : (
              <p className="mt-1 text-sm break-words whitespace-pre-wrap text-foreground">
                {rejectReasonText}
              </p>
            )}
          </div>

          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Hoa hồng nền tảng
            </p>
            {canEditCommission ? (
              <div className="mt-2">
                <LandlordCommissionForm
                  key={profile.commissionPercent ?? "__unset__"}
                  userId={user.id}
                  commissionPercent={profile.commissionPercent}
                />
              </div>
            ) : (
              <p className="mt-1 text-sm text-foreground">
                {profile.commissionPercent === null ? (
                  <span className="text-muted-foreground">Chưa đặt</span>
                ) : (
                  <span className="font-mono">
                    {profile.commissionPercent}%
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
      </DetailSection>

      <DetailSection
        title="Dòng thời gian"
        description="Các mốc xử lý hồ sơ hiện có."
      >
        <Timeline items={timelineItems} />
      </DetailSection>

      {reasonDialogKind !== null ? (
        <LandlordReasonDialog
          open
          onOpenChange={(open) => {
            if (!open) setReasonDialogKind(null);
          }}
          userId={user.id}
          userName={displayName}
          kind={reasonDialogKind}
        />
      ) : null}

      {confirmDialogKind !== null ? (
        <LandlordKycConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmDialogKind(null);
          }}
          userId={user.id}
          userName={displayName}
          kind={confirmDialogKind}
          identityComplete={identity.isComplete}
          missingIdentityItems={missingIdentityItems}
        />
      ) : null}
    </div>
  );
}
