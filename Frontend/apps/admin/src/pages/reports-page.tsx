import type { AdminReport } from "@repo/types";
import {
  Button,
  DataTable,
  DateTimeText,
  EmptyState,
  ErrorState,
  FilterBar,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  cn,
  type DataTableColumn,
  type TabItem,
} from "@repo/ui";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronRight, Flag } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ReportReasonBadge,
  ReportTargetTypeBadge,
} from "../components/reports/report-badges";
import {
  DEFAULT_REPORT_TAB,
  REPORT_EMPTY_COPY,
  REPORT_PAGE_SIZE,
  REPORT_REASON_OPTIONS,
  REPORT_SEARCH_MAX_LENGTH,
  REPORT_TABS,
  REPORT_TARGET_TYPE_OPTIONS,
  parseReportReason,
  parseReportTab,
  parseReportTargetType,
  type ReportReason,
  type ReportTab,
  type ReportTargetType,
} from "../lib/report-labels";
import { adminKeys } from "../lib/query-keys";
import { supportApi } from "../lib/support-api";

const NO_MATCH_COPY = {
  title: "Không tìm thấy báo cáo phù hợp",
  description: "Không có báo cáo nào khớp với từ khóa và bộ lọc hiện tại.",
} as const;

const parsePage = (value: string | null): number => {
  if (value === null) return 1;

  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
};

const REPORT_COLUMNS: DataTableColumn<AdminReport>[] = [
  {
    key: "id",
    header: "ID",
    width: "72px",
    cell: (report) => (
      <span className="font-mono text-xs font-medium text-foreground">
        #{report.id}
      </span>
    ),
  },
  {
    key: "reporter",
    header: "Người báo cáo",
    width: "168px",
    cell: (report) => {
      const name = report.reporter?.fullName ?? "Không rõ";

      return (
        <div className="min-w-0">
          <p
            className={cn(
              "truncate text-sm font-medium",
              report.reporter === null
                ? "text-muted-foreground"
                : "text-foreground",
            )}
            title={name}
          >
            {name}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
            #{report.reporter?.id ?? report.reporterId}
          </p>
        </div>
      );
    },
  },
  {
    key: "target",
    header: "Đối tượng",
    width: "150px",
    cell: (report) => (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <ReportTargetTypeBadge targetType={report.targetType} />
        <span className="font-mono text-xs font-medium text-foreground">
          #{report.targetId}
        </span>
      </span>
    ),
  },
  {
    key: "reason",
    header: "Lý do",
    width: "172px",
    cell: (report) => <ReportReasonBadge reason={report.reason} />,
  },
  {
    key: "description",
    header: "Mô tả",
    cell: (report) => {
      const description = report.description?.trim() ?? "";

      if (description === "") {
        return <span className="text-xs text-muted-foreground">—</span>;
      }

      return (
        <p
          className="line-clamp-2 max-w-[320px] text-sm leading-relaxed text-foreground"
          title={description}
        >
          {description}
        </p>
      );
    },
  },
  {
    key: "status",
    header: "Trạng thái",
    width: "132px",
    cell: (report) => <StatusBadge domain="report" status={report.status} />,
  },
  {
    key: "createdAt",
    header: "Tạo lúc",
    width: "112px",
    cell: (report) => (
      <DateTimeText
        value={report.createdAt}
        mode="date"
        className="text-xs text-muted-foreground"
      />
    ),
  },
  {
    key: "handler",
    header: "Người xử lý",
    width: "150px",
    cell: (report) => {
      const handlerName =
        report.handler?.fullName ??
        (report.handledBy !== null ? `#${report.handledBy}` : undefined);

      if (handlerName === undefined && report.handledAt === null) {
        return <span className="text-xs text-muted-foreground">—</span>;
      }

      return (
        <div className="min-w-0 space-y-0.5">
          {handlerName !== undefined ? (
            <p
              className="truncate text-xs font-medium text-foreground"
              title={handlerName}
            >
              {handlerName}
            </p>
          ) : null}
          {report.handledAt !== null ? (
            <DateTimeText
              value={report.handledAt}
              mode="date"
              className="block text-[11px] text-muted-foreground"
            />
          ) : null}
        </div>
      );
    },
  },
  {
    key: "go",
    header: <span className="sr-only">Chi tiết</span>,
    width: "44px",
    align: "right",
    hideBelow: "md",
    cell: () => (
      <ChevronRight
        className="size-4 text-muted-foreground"
        aria-hidden
      />
    ),
  },
];

export function ReportsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const status = parseReportTab(searchParams.get("status"));
  const targetType = parseReportTargetType(searchParams.get("targetType"));
  const reason = parseReportReason(searchParams.get("reason"));
  const page = parsePage(searchParams.get("page"));
  const searchTerm = q.trim().slice(0, REPORT_SEARCH_MAX_LENGTH);

  const writeParams = (next: {
    q: string;
    status: ReportTab;
    targetType: ReportTargetType | "";
    reason: ReportReason | "";
    page: number;
  }) => {
    const params = new URLSearchParams();
    const nextQ = next.q.trim().slice(0, REPORT_SEARCH_MAX_LENGTH);

    if (next.status !== DEFAULT_REPORT_TAB) params.set("status", next.status);
    if (next.targetType !== "") params.set("targetType", next.targetType);
    if (next.reason !== "") params.set("reason", next.reason);
    if (nextQ !== "") params.set("q", nextQ);
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const currentParams = { q, status, targetType, reason };

  const queryParams = {
    page,
    limit: REPORT_PAGE_SIZE,
    status: status === "all" ? undefined : status,
    targetType: targetType === "" ? undefined : targetType,
    reason: reason === "" ? undefined : reason,
    search: searchTerm === "" ? undefined : searchTerm,
  };

  const query = useQuery({
    queryKey: adminKeys.reports(queryParams),
    queryFn: () => supportApi.listReports(queryParams),
    placeholderData: keepPreviousData,
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const hasFilterInputs =
    searchTerm !== "" || targetType !== "" || reason !== "";
  const hasActiveFilters = hasFilterInputs || status !== DEFAULT_REPORT_TAB;

  const clearFilters = () => {
    writeParams({
      q: "",
      status: DEFAULT_REPORT_TAB,
      targetType: "",
      reason: "",
      page: 1,
    });
  };

  const handleSearchChange = (value: string) => {
    if (value.trim().slice(0, REPORT_SEARCH_MAX_LENGTH) === searchTerm) return;

    writeParams({
      ...currentParams,
      q: value.slice(0, REPORT_SEARCH_MAX_LENGTH),
      page: 1,
    });
  };

  const handleTargetTypeChange = (value: string) => {
    const nextTargetType = parseReportTargetType(value === "" ? null : value);

    if (nextTargetType === targetType) return;

    writeParams({ ...currentParams, targetType: nextTargetType, page: 1 });
  };

  const handleReasonChange = (value: string) => {
    const nextReason = parseReportReason(value === "" ? null : value);

    if (nextReason === reason) return;

    writeParams({ ...currentParams, reason: nextReason, page: 1 });
  };

  const handleStatusChange = (value: string) => {
    const nextStatus = parseReportTab(value);

    if (nextStatus === status) return;

    writeParams({ ...currentParams, status: nextStatus, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({ ...currentParams, page: Math.max(1, nextPage) });
  };

  const emptyCopy = hasFilterInputs ? NO_MATCH_COPY : REPORT_EMPTY_COPY[status];

  const tabs: TabItem[] = REPORT_TABS.map((tab) => ({
    value: tab.value,
    label: tab.label,
    count:
      tab.value === status && pagination !== null && !query.isError
        ? pagination.total
        : undefined,
  }));

  return (
    <div>
      <PageHeader
        title="Báo cáo vi phạm"
        description="Tiếp nhận và xử lý báo cáo từ người dùng về nhà, tin đăng, đánh giá..."
      />

      <Tabs
        variant="underline"
        ariaLabel="Lọc báo cáo theo trạng thái"
        items={tabs}
        value={status}
        onValueChange={handleStatusChange}
        className="mb-3"
      />

      <FilterBar
        onReset={hasActiveFilters ? clearFilters : undefined}
        resetLabel="Xoá bộ lọc"
      >
        <SearchInput
          value={q}
          onChange={handleSearchChange}
          placeholder="Tìm theo mô tả…"
          ariaLabel="Tìm báo cáo theo mô tả"
          debounceMs={300}
          className="sm:ml-auto"
        />
        <Select
          aria-label="Lọc theo loại đối tượng"
          value={targetType}
          onChange={(event) => handleTargetTypeChange(event.target.value)}
          className="h-9 w-full shrink-0 text-sm sm:w-44"
        >
          <option value="">Tất cả đối tượng</option>
          {REPORT_TARGET_TYPE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Lọc theo lý do"
          value={reason}
          onChange={(event) => handleReasonChange(event.target.value)}
          className="h-9 w-full shrink-0 text-sm sm:w-44"
        >
          <option value="">Tất cả lý do</option>
          {REPORT_REASON_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
      </FilterBar>

      {query.isError ? (
        <ErrorState
          title="Không thể tải danh sách báo cáo vi phạm"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={REPORT_COLUMNS}
            rows={items}
            rowKey={(report) => report.id}
            loading={query.isPending}
            skeletonRows={8}
            onRowClick={(report) => navigate(`/reports/${report.id}`)}
            ariaLabel="Danh sách báo cáo vi phạm"
            empty={
              <EmptyState
                icon={<Flag className="size-5" strokeWidth={1.8} />}
                title={emptyCopy.title}
                description={emptyCopy.description}
                action={
                  hasFilterInputs ? (
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      Xoá bộ lọc
                    </Button>
                  ) : status !== "all" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        writeParams({
                          ...currentParams,
                          status: "all",
                          page: 1,
                        })
                      }
                    >
                      Xem tất cả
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
              itemLabel="báo cáo"
            />
          ) : null}
        </>
      )}
    </div>
  );
}
