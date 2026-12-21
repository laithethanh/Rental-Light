import { ApiError } from "@repo/api-client";
import { PERMISSION_CODES } from "@repo/types";
import {
  Button,
  DateTimeText,
  DetailSection,
  ErrorState,
  ForbiddenState,
  KeyValueList,
  NotFoundState,
  PageHeader,
  StatusBadge,
  type KeyValueItem,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Flag,
  Lock,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ReportReasonBadge,
  ReportTargetTypeBadge,
} from "../components/reports/report-badges";
import { ReportDetailSkeleton } from "../components/reports/report-detail-skeleton";
import { ReportStatusDialog } from "../components/reports/report-status-dialog";
import { EntityLink } from "../components/subscriptions/entity-link";
import {
  REPORT_TARGET_TYPE_LABELS,
  type ReportTargetType,
} from "../lib/report-labels";
import {
  getReportErrorCode,
  type ReportStatusUpdate,
} from "../lib/report-mutations";
import { adminKeys } from "../lib/query-keys";
import { supportApi } from "../lib/support-api";

const DESTRUCTIVE_OUTLINE_CLASS =
  "border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/30";

const parseReportId = (value: string | undefined): number | null => {
  if (value === undefined || !/^\d+$/.test(value)) return null;

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

function DetailBreadcrumb({ reportId }: { reportId?: number }) {
  return (
    <>
      <Link
        to="/reports"
        className="transition-colors hover:text-foreground"
      >
        Báo cáo
      </Link>
      <ChevronRight className="size-3.5" aria-hidden />
      <span className="max-w-[220px] truncate font-mono text-foreground">
        {reportId !== undefined ? `#${reportId}` : "Chi tiết"}
      </span>
    </>
  );
}

function InvalidReportLink() {
  const navigate = useNavigate();

  return (
    <div>
      <PageHeader
        backTo="/reports"
        breadcrumb={<DetailBreadcrumb />}
        title="Liên kết không hợp lệ"
        description="Không thể xác định báo cáo cần xem."
      />
      <NotFoundState
        title="Liên kết không hợp lệ"
        message="Mã báo cáo không hợp lệ."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/reports")}
          >
            Về danh sách báo cáo
          </Button>
        }
      />
    </div>
  );
}

export function ReportDetailPage() {
  const { reportId: reportIdParam } = useParams<{ reportId: string }>();
  const reportId = parseReportId(reportIdParam);

  if (reportId === null) {
    return <InvalidReportLink />;
  }

  return <ReportDetailContent key={reportId} reportId={reportId} />;
}

interface TargetLinkConfig {
  to: string;
  permission: string;
  ariaLabel: string;
}

const resolveTargetLink = (
  targetType: ReportTargetType,
  targetId: number,
  reportId: number,
): TargetLinkConfig | null => {
  switch (targetType) {
    case "house":
      return {
        to: `/houses/${targetId}`,
        permission: PERMISSION_CODES.HOUSE_REVIEW,
        ariaLabel: `Xem nhà #${targetId}`,
      };
    case "listing":
      return {
        to: `/listings/${targetId}`,
        permission: PERMISSION_CODES.LISTING_MODERATE,
        ariaLabel: `Xem tin đăng #${targetId}`,
      };
    case "user":
      return {
        to: `/users/${targetId}`,
        permission: PERMISSION_CODES.ACCOUNTS_VIEW,
        ariaLabel: `Xem người dùng #${targetId}`,
      };
    case "review":
      return {
        to: "/reviews",
        permission: PERMISSION_CODES.REVIEW_MODERATE,
        ariaLabel: `Mở danh sách đánh giá cho báo cáo #${reportId}`,
      };
    case "room":
      return null;
  }
};

function ReportDetailContent({ reportId }: { reportId: number }) {
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [dialogKind, setDialogKind] = useState<ReportStatusUpdate | null>(
    null,
  );

  const query = useQuery({
    queryKey: adminKeys.report(reportId),
    queryFn: () => supportApi.getReport(reportId),
  });

  if (query.isError) {
    const errorStatus =
      query.error instanceof ApiError ? query.error.status : undefined;
    const errorCode = getReportErrorCode(query.error);
    const isNotFound =
      errorStatus === 404 || errorCode === "REPORT_NOT_FOUND";
    const isForbidden = errorStatus === 403;

    return (
      <div>
        <PageHeader
          backTo="/reports"
          breadcrumb={<DetailBreadcrumb />}
          title="Chi tiết báo cáo"
          description="Không thể tải thông tin báo cáo."
        />
        {isNotFound ? (
          <NotFoundState
            title="Không tìm thấy báo cáo"
            message="Báo cáo này không tồn tại hoặc đã bị xoá."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/reports")}
              >
                Về danh sách báo cáo
              </Button>
            }
          />
        ) : isForbidden ? (
          <ForbiddenState
            permission={PERMISSION_CODES.REPORT_MODERATE}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/reports")}
              >
                Về danh sách báo cáo
              </Button>
            }
          />
        ) : (
          <ErrorState
            title="Không thể tải chi tiết báo cáo vi phạm"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        )}
      </div>
    );
  }

  if (query.isPending || query.data === undefined) {
    return <ReportDetailSkeleton />;
  }

  const report = query.data;
  const canModerate = permissions.has(PERMISSION_CODES.REPORT_MODERATE);
  const canViewAccounts = permissions.has(PERMISSION_CODES.ACCOUNTS_VIEW);

  const isOpen = report.status === "open";
  const isReviewing = report.status === "reviewing";
  const isClosed = report.status === "resolved" || report.status === "dismissed";

  const description = report.description?.trim() ?? "";

  const reporterFullName = report.reporter?.fullName.trim() ?? "";
  const reporterName =
    reporterFullName === "" ? "Không rõ" : reporterFullName;
  const reporterId = report.reporter?.id ?? report.reporterId;
  const reporterPhone = report.reporter?.phone.trim() ?? "";
  const reporterMeta =
    reporterPhone === ""
      ? `#${reporterId}`
      : `#${reporterId} · ${reporterPhone}`;

  const targetLink = resolveTargetLink(
    report.targetType,
    report.targetId,
    report.id,
  );

  const reportItems: KeyValueItem[] = [
    {
      label: "Người báo cáo",
      value: (
        <span className="flex min-w-0 flex-col gap-0.5">
          <EntityLink
            to={`/users/${reporterId}`}
            enabled={canViewAccounts}
            ariaLabel={`Xem người báo cáo ${reporterName}`}
            className="w-fit font-sans text-sm font-medium"
          >
            {reporterName}
          </EntityLink>
          <span className="font-mono text-[11px] text-muted-foreground">
            {reporterMeta}
          </span>
        </span>
      ),
    },
    {
      label: "Loại đối tượng",
      value: <ReportTargetTypeBadge targetType={report.targetType} />,
    },
    {
      label: "Đối tượng",
      value:
        targetLink !== null ? (
          <EntityLink
            to={targetLink.to}
            enabled={permissions.has(targetLink.permission)}
            ariaLabel={targetLink.ariaLabel}
          >
            #{report.targetId}
          </EntityLink>
        ) : (
          <span className="font-mono text-xs text-muted-foreground">
            #{report.targetId}
          </span>
        ),
    },
    {
      label: "Lý do",
      value: <ReportReasonBadge reason={report.reason} />,
    },
    {
      label: "Mô tả",
      value:
        description !== "" ? (
          <span className="whitespace-pre-wrap break-words">
            {description}
          </span>
        ) : undefined,
    },
  ];

  const handledAtLabel =
    report.status === "reviewing"
      ? "Bắt đầu xử lý"
      : report.status === "resolved"
        ? "Giải quyết lúc"
        : report.status === "dismissed"
          ? "Bỏ qua lúc"
          : "Xử lý lúc";

  const handlerId = report.handler?.id ?? report.handledBy;

  const handlerItems: KeyValueItem[] = [
    {
      label: "Người xử lý",
      value:
        report.handler !== null ? (
          <span className="inline-flex flex-wrap items-center gap-1.5">
            <span>{report.handler.fullName}</span>
            <span className="font-mono text-[11px] text-muted-foreground">
              #{report.handler.id}
            </span>
          </span>
        ) : handlerId !== null ? (
          <span className="font-mono text-xs text-muted-foreground">
            #{handlerId}
          </span>
        ) : undefined,
    },
    {
      label: handledAtLabel,
      value:
        report.handledAt !== null ? (
          <DateTimeText value={report.handledAt} />
        ) : undefined,
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        backTo="/reports"
        breadcrumb={<DetailBreadcrumb reportId={report.id} />}
        title={
          <span className="flex min-w-0 items-center gap-3">
            <span
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-admin-accent-soft text-admin-accent-strong"
              aria-hidden
            >
              <Flag className="size-5" strokeWidth={1.9} />
            </span>
            <span className="min-w-0">
              <span className="block truncate">Báo cáo #{report.id}</span>
              <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                {REPORT_TARGET_TYPE_LABELS[report.targetType]} · #
                {report.targetId}
              </span>
            </span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="report" status={report.status} />
            <ReportReasonBadge reason={report.reason} />
            <span>
              Gửi lúc <DateTimeText value={report.createdAt} />
            </span>
          </span>
        }
        actions={
          isOpen && canModerate ? (
            <Button
              size="md"
              leftIcon={<ClipboardCheck className="size-4" aria-hidden />}
              onClick={() => setDialogKind("reviewing")}
            >
              Nhận xử lý
            </Button>
          ) : isReviewing && canModerate ? (
            <>
              <Button
                variant="outline"
                size="md"
                leftIcon={<X className="size-4" aria-hidden />}
                className={DESTRUCTIVE_OUTLINE_CLASS}
                onClick={() => setDialogKind("dismissed")}
              >
                Bỏ qua
              </Button>
              <Button
                size="md"
                leftIcon={<CheckCircle2 className="size-4" aria-hidden />}
                onClick={() => setDialogKind("resolved")}
              >
                Đã giải quyết
              </Button>
            </>
          ) : isClosed ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
              <Lock className="size-3.5" aria-hidden />
              Đã đóng
            </span>
          ) : undefined
        }
        className="pb-2"
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <DetailSection
          title="Nội dung báo cáo"
          description="Thông tin người gửi và nội dung được báo cáo."
        >
          <KeyValueList items={reportItems} columns={1} />
        </DetailSection>

        <DetailSection
          title="Người xử lý"
          description="Quản trị viên phụ trách tiếp nhận và xử lý báo cáo."
        >
          <KeyValueList items={handlerItems} columns={1} />
        </DetailSection>
      </div>

      {dialogKind !== null ? (
        <ReportStatusDialog
          open
          onOpenChange={(open) => {
            if (!open) setDialogKind(null);
          }}
          reportId={report.id}
          kind={dialogKind}
        />
      ) : null}
    </div>
  );
}
