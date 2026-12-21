import { PERMISSION_CODES, type SystemReport } from "@repo/types";
import { Button, DateTimeText, EmptyState, ErrorState, PageHeader } from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Decimal from "decimal.js";
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  Flag,
  LayoutDashboard,
  LayoutList,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ActivityList } from "../components/dashboard/activity-list";
import { DashboardKpis } from "../components/dashboard/dashboard-kpis";
import { DashboardPeriodSummary } from "../components/dashboard/dashboard-period-summary";
import { DashboardSkeleton } from "../components/dashboard/dashboard-skeleton";
import {
  periodLabelOf,
  toQueryRange,
  type DateOnlyRange,
  type FixedPeriodPreset,
  type PeriodPreset,
} from "../components/dashboard/period";
import { PeriodFilter } from "../components/dashboard/period-filter";
import { QueueCard } from "../components/dashboard/queue-card";
import { SectionHeading } from "../components/dashboard/section-heading";
import { adminKeys } from "../lib/query-keys";
import { supportApi } from "../lib/support-api";

const isZeroMoney = (value: string): boolean => {
  try {
    return new Decimal(value).isZero();
  } catch {
    return false;
  }
};

const isReportEmpty = (report: SystemReport): boolean => {
  const { overview, period } = report;
  const counts = [
    overview.users.total,
    overview.users.active,
    overview.users.locked,
    overview.landlords.pendingApplications,
    overview.landlords.approved,
    overview.landlords.suspended,
    overview.houses.total,
    overview.houses.published,
    overview.houses.pendingReview,
    overview.listings.published,
    overview.listings.pendingReview,
    overview.contracts.active,
    overview.bills.outstanding,
    overview.bills.overdue,
    overview.reports.pending,
    overview.reviews.visible,
    overview.subscriptionInvoices.outstanding,
    period.paymentCount,
    period.subscriptionPaymentCount,
    period.newUsers,
  ];

  return (
    counts.every((count) => count === 0) &&
    isZeroMoney(overview.bills.outstandingAmount) &&
    isZeroMoney(overview.subscriptionInvoices.outstandingAmount) &&
    isZeroMoney(period.paymentAmount) &&
    isZeroMoney(period.subscriptionPaymentAmount)
  );
};

export function DashboardPage() {
  const permissions = usePermissions();
  const canViewActivity = permissions.has(PERMISSION_CODES.SYSTEM_LOG_VIEW);

  const [preset, setPreset] = useState<PeriodPreset>("30d");
  const [customRange, setCustomRange] = useState<DateOnlyRange | null>(null);
  const queryRange = useMemo(
    () => toQueryRange(preset, customRange),
    [preset, customRange],
  );
  const selectedPeriodLabel = periodLabelOf(preset, customRange);

  const reportQuery = useQuery({
    queryKey: adminKeys.dashboard({
      from: queryRange.from,
      to: queryRange.to,
    }),
    queryFn: () =>
      supportApi.getSystemReport({
        from: queryRange.from,
        to: queryRange.to,
      }),
    placeholderData: keepPreviousData,
  });

  const activityQuery = useQuery({
    queryKey: adminKeys.activityLogs({ page: 1, limit: 6 }),
    queryFn: () => supportApi.listActivityLogs({ page: 1, limit: 6 }),
    enabled: canViewActivity,
  });

  const report = reportQuery.data;
  const updatedAt = reportQuery.isError ? undefined : report?.generatedAt;
  const isRefreshingReport = !reportQuery.isPending && reportQuery.isFetching;

  const reloadReport = () => {
    void reportQuery.refetch();
  };

  const handlePresetChange = (next: FixedPeriodPreset) => {
    setPreset(next);
  };

  const handleCustomChange = (range: DateOnlyRange) => {
    setCustomRange(range);
    setPreset("custom");
  };

  const headerDescription = (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-1">
      <span className="inline-flex items-center gap-1.5 font-medium text-foreground/85">
        <span className="relative inline-flex size-2 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex size-full rounded-full bg-admin-accent/30" />
          <span className="relative inline-flex size-2 rounded-full bg-admin-accent" />
        </span>
        Sức khỏe nền tảng
      </span>
      {reportQuery.isPending ? (
        <>
          <span aria-hidden="true" className="text-muted-foreground/50">
            ·
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Loader2
              className="size-3.5 animate-spin"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            Đang tải số liệu
          </span>
        </>
      ) : updatedAt !== undefined ? (
        <>
          <span aria-hidden="true" className="text-muted-foreground/50">
            ·
          </span>
          <span>
            Cập nhật <DateTimeText value={updatedAt} />
          </span>
        </>
      ) : null}
      {isRefreshingReport ? (
        <span
          role="status"
          className="inline-flex items-center gap-1.5 font-medium text-admin-accent-strong"
        >
          <Loader2
            className="size-3.5 animate-spin"
            strokeWidth={1.9}
            aria-hidden="true"
          />
          Đang cập nhật
        </span>
      ) : null}
    </span>
  );

  let reportBody: ReactNode;

  if (reportQuery.isPending) {
    reportBody = <DashboardSkeleton />;
  } else if (reportQuery.isError || report === undefined) {
    reportBody = (
      <ErrorState
        title="Không thể tải tổng quan vận hành"
        error={reportQuery.error}
        onRetry={reloadReport}
      />
    );
  } else if (isReportEmpty(report)) {
    reportBody = (
      <EmptyState
        icon={<LayoutDashboard className="size-5" strokeWidth={1.8} />}
        title="Chưa có dữ liệu vận hành"
        description="Các chỉ số và hàng đợi sẽ xuất hiện khi hệ thống có người dùng, nhà hoặc giao dịch."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={reloadReport}
            leftIcon={<RefreshCw aria-hidden="true" />}
          >
            Tải lại
          </Button>
        }
      />
    );
  } else {
    const { overview, period } = report;

    reportBody = (
      <>
        <DashboardKpis overview={overview} />

        <section
          aria-labelledby="dashboard-queues-heading"
          className="space-y-3"
        >
          <SectionHeading
            id="dashboard-queues-heading"
            title="Hàng đợi cần xử lý"
          />
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
            <QueueCard
              title="Nhà chờ duyệt"
              count={overview.houses.pendingReview}
              description="Duyệt nhà trước khi hiển thị công khai"
              to="/houses?status=pending_review"
              icon={<Building2 strokeWidth={1.9} />}
              tone="warning"
            />
            <QueueCard
              title="Tin đăng chờ duyệt"
              count={overview.listings.pendingReview}
              description="Kiểm duyệt tin đăng mới từ chủ trọ"
              to="/listings?status=pending_review"
              icon={<LayoutList strokeWidth={1.9} />}
              tone="info"
            />
            <QueueCard
              title="Hồ sơ chủ trọ chờ"
              count={overview.landlords.pendingApplications}
              description="Xác minh hồ sơ KYC đang chờ"
              to="/landlord-applications?kycStatus=pending"
              icon={<ClipboardCheck strokeWidth={1.9} />}
              tone="accent"
            />
            <QueueCard
              title="Báo cáo chờ xử lý"
              count={overview.reports.pending}
              description="Xem xét báo cáo vi phạm từ người dùng"
              to="/reports?status=open"
              icon={<Flag strokeWidth={1.9} />}
              tone="danger"
            />
          </div>
        </section>

        <DashboardPeriodSummary
          period={period}
          periodLabel={selectedPeriodLabel}
          isFetching={isRefreshingReport}
        />
      </>
    );
  }

  const activitySection = canViewActivity ? (
    <section
      aria-labelledby="dashboard-activity-heading"
      aria-busy={activityQuery.isFetching || undefined}
      className="space-y-3"
    >
      <SectionHeading
        id="dashboard-activity-heading"
        title="Hoạt động gần đây"
        action={
          <Link
            to="/activity-logs"
            className="inline-flex items-center gap-1 rounded-md text-xs font-semibold text-admin-accent-strong transition-colors outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            Xem tất cả
            <ArrowRight
              className="size-3.5"
              strokeWidth={2}
              aria-hidden="true"
            />
          </Link>
        }
      />
      {activityQuery.isError ? (
        <ErrorState
          title="Không thể tải hoạt động gần đây"
          error={activityQuery.error}
          onRetry={() => void activityQuery.refetch()}
        />
      ) : (
        <ActivityList
          logs={activityQuery.data?.data ?? []}
          loading={activityQuery.isPending}
        />
      )}
    </section>
  ) : null;

  const body = reportQuery.isPending ? (
    <DashboardSkeleton />
  ) : (
    <div className="space-y-5 sm:space-y-6">
      {reportBody}
      {activitySection}
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Tổng quan"
        description={headerDescription}
        actions={
          <PeriodFilter
            value={preset}
            customRange={customRange}
            onPresetChange={handlePresetChange}
            onCustomChange={handleCustomChange}
          />
        }
      />
      {body}
    </div>
  );
}
