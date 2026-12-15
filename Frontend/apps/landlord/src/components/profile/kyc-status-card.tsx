import type { LandlordKycStatus } from "@repo/types";
import { Button, StatusBadge } from "@repo/ui";
import {
  BadgeCheck,
  Check,
  CircleAlert,
  Clock3,
  Loader2,
  RefreshCw,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import { cn } from "../../lib/cn";
import { formatDateTimeValue } from "../../lib/format";

export interface KycStatusCardProps {
  kycStatus: LandlordKycStatus | null;
  rejectReason: string | null;
  reviewedAt: string | null;
  identityComplete: boolean;
  hasProfile: boolean;
  canResubmit: boolean;
  resubmitting?: boolean;
  onResubmit: () => void;
}

const STATUS_COPY: Record<
  LandlordKycStatus,
  { title: string; description: string; tone: string; icon: typeof ShieldCheck }
> = {
  pending: {
    title: "Hồ sơ đang chờ duyệt",
    description:
      "Quản trị viên sẽ kiểm tra thông tin chủ trọ và ảnh CCCD của bạn. Thời gian duyệt thường trong 1–2 ngày làm việc.",
    tone: "border-status-yellow-fg/25 bg-status-yellow-bg/60 text-status-yellow-fg",
    icon: Clock3,
  },
  approved: {
    title: "Hồ sơ đã được xác minh",
    description:
      "Bạn đã được xác minh danh tính chủ trọ và có thể tạo nhà, đăng tin cho thuê.",
    tone: "border-status-green-fg/25 bg-status-green-bg/60 text-status-green-fg",
    icon: BadgeCheck,
  },
  rejected: {
    title: "Hồ sơ bị từ chối",
    description:
      "Vui lòng kiểm tra lý do bên dưới, cập nhật thông tin cần thiết rồi nộp lại hồ sơ.",
    tone: "border-status-red-fg/25 bg-status-red-bg/60 text-status-red-fg",
    icon: CircleAlert,
  },
  suspended: {
    title: "Tài khoản chủ trọ đang bị tạm ngưng",
    description:
      "Bạn vẫn xem được hồ sơ nhưng không thể cập nhật hay nộp lại. Vui lòng liên hệ quản trị viên nền tảng để được hỗ trợ.",
    tone: "border-destructive/30 bg-destructive/10 text-destructive",
    icon: ShieldX,
  },
};

function Stepper({
  hasProfile,
  identityComplete,
}: {
  hasProfile: boolean;
  identityComplete: boolean;
}) {
  const steps = [
    { label: "Xác minh danh tính", done: identityComplete },
    { label: "Hồ sơ chủ trọ", done: hasProfile },
  ];

  return (
    <ol className="grid gap-3 sm:grid-cols-2" aria-label="Các bước hoàn thiện hồ sơ">
      {steps.map((step, index) => (
        <li
          key={step.label}
          className={cn(
            "flex items-center gap-3 rounded-xl border px-3 py-2.5",
            step.done
              ? "border-status-green-fg/25 bg-status-green-bg/40"
              : "border-border bg-card",
          )}
        >
          <span
            aria-hidden
            className={cn(
              "grid size-7 shrink-0 place-items-center rounded-full border text-xs font-bold",
              step.done
                ? "border-status-green-fg/40 bg-status-green-bg text-status-green-fg"
                : "border-border bg-muted text-muted-foreground",
            )}
          >
            {step.done ? <Check className="size-4" strokeWidth={2.4} /> : index + 1}
          </span>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Bước {index + 1}</p>
            <p className="truncate text-sm font-medium text-foreground">
              {step.label}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function KycStatusCard({
  kycStatus,
  rejectReason,
  reviewedAt,
  identityComplete,
  hasProfile,
  canResubmit,
  resubmitting = false,
  onResubmit,
}: KycStatusCardProps) {
  const copy = kycStatus === null ? null : STATUS_COPY[kycStatus];
  const Icon = copy?.icon ?? ShieldCheck;

  return (
    <section className="surface-panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
            <ShieldCheck className="size-4.5" strokeWidth={1.9} aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">
              Trạng thái xác minh
            </h2>
            <p className="text-xs text-muted-foreground">
              Hồ sơ chủ trọ và danh tính (CCCD)
            </p>
          </div>
        </div>
        {kycStatus === null ? (
          <span className="inline-flex items-center rounded-full bg-status-gray-bg px-2.5 py-0.5 text-xs font-medium text-status-gray-fg">
            Chưa nộp hồ sơ
          </span>
        ) : (
          <StatusBadge domain="landlord_kyc" status={kycStatus} />
        )}
      </div>

      <div className="space-y-4 px-4 py-4 sm:px-5">
        <Stepper hasProfile={hasProfile} identityComplete={identityComplete} />

        {copy !== null ? (
          <div className={cn("flex items-start gap-2.5 rounded-xl border px-3.5 py-3", copy.tone)}>
            <Icon className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold">{copy.title}</p>
              <p className="text-xs leading-relaxed opacity-90">{copy.description}</p>
              {kycStatus === "rejected" && rejectReason !== null && rejectReason.trim() !== "" ? (
                <p className="mt-1 rounded-lg bg-card/70 px-2.5 py-2 text-xs leading-relaxed text-foreground">
                  <span className="font-semibold">Lý do: </span>
                  {rejectReason}
                </p>
              ) : null}
              {reviewedAt !== null ? (
                <p className="pt-0.5 text-xs opacity-80">
                  Cập nhật lúc {formatDateTimeValue(reviewedAt)}
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-3.5 py-3 text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
            <p className="text-xs leading-relaxed">
              {identityComplete
                ? "Bạn đã hoàn tất xác minh danh tính. Gửi hồ sơ chủ trọ để quản trị viên xét duyệt và mở khóa tính năng tạo nhà, đăng tin."
                : "Hoàn tất xác minh danh tính (CCCD) trước, sau đó gửi hồ sơ chủ trọ để được xét duyệt."}
            </p>
          </div>
        )}

        {kycStatus === "rejected" ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {identityComplete
                ? "Sau khi nộp lại, hồ sơ sẽ chuyển về trạng thái chờ duyệt."
                : "Cần hoàn tất xác minh danh tính trước khi nộp lại."}
            </p>
            <Button
              size="sm"
              loading={resubmitting}
              disabled={!canResubmit}
              leftIcon={
                resubmitting ? undefined : (
                  <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
                )
              }
              onClick={onResubmit}
            >
              Nộp lại hồ sơ
            </Button>
          </div>
        ) : null}

        {resubmitting ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            Đang gửi hồ sơ...
          </p>
        ) : null}
      </div>
    </section>
  );
}
