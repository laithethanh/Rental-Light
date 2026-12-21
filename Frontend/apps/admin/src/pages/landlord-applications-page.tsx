import type { AdminLandlordListItem } from "@repo/types";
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
import { useQuery } from "@tanstack/react-query";
import { BadgeCheck, ChevronRight, ClipboardCheck } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { adminApi } from "../lib/admin-api";
import type { LandlordKycStatus } from "../lib/landlord-kyc-mutations";
import { adminKeys } from "../lib/query-keys";

const PAGE_SIZE = 20;

type KycFilter = "all" | LandlordKycStatus;

const KYC_STATUSES: readonly LandlordKycStatus[] = [
  "pending",
  "approved",
  "rejected",
  "suspended",
];

const STATUS_TABS: ReadonlyArray<{ value: KycFilter; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "pending", label: "Chờ duyệt" },
  { value: "approved", label: "Đã duyệt" },
  { value: "rejected", label: "Bị từ chối" },
  { value: "suspended", label: "Tạm ngưng" },
];

const EMPTY_COPY: Record<KycFilter, { title: string; description: string }> = {
  all: {
    title: "Chưa có hồ sơ chủ trọ",
    description: "Chưa có hồ sơ chủ trọ nào trong hệ thống.",
  },
  pending: {
    title: "Không có hồ sơ chờ duyệt",
    description: "Tất cả hồ sơ chủ trọ đã được xử lý.",
  },
  approved: {
    title: "Không có hồ sơ đã duyệt",
    description: "Chưa có hồ sơ chủ trọ nào được duyệt.",
  },
  rejected: {
    title: "Không có hồ sơ bị từ chối",
    description: "Chưa có hồ sơ chủ trọ nào bị từ chối.",
  },
  suspended: {
    title: "Không có hồ sơ tạm ngưng",
    description: "Chưa có hồ sơ chủ trọ nào bị tạm ngưng.",
  },
};

const isKycStatus = (value: string): value is LandlordKycStatus =>
  (KYC_STATUSES as readonly string[]).includes(value);

const parseKycFilter = (value: string | null): KycFilter => {
  if (value === "all") return "all";

  return value !== null && isKycStatus(value) ? value : "pending";
};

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

export function LandlordApplicationsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const status = parseKycFilter(searchParams.get("kycStatus"));
  const page = parsePage(searchParams.get("page"));
  const searchTerm = q.trim();
  const hasActiveFilters = searchTerm !== "" || status !== "pending";

  const writeParams = (next: {
    q: string;
    status: KycFilter;
    page: number;
  }) => {
    const params = new URLSearchParams();
    const nextQ = next.q.trim();

    if (next.status !== "pending") params.set("kycStatus", next.status);
    if (nextQ !== "") params.set("q", nextQ);
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const queryParams = {
    page,
    limit: PAGE_SIZE,
    kycStatus: status === "all" ? undefined : status,
    search: searchTerm === "" ? undefined : searchTerm,
  };

  const query = useQuery({
    queryKey: adminKeys.landlordApplications(queryParams),
    queryFn: () => adminApi.listLandlordApplications(queryParams),
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const handleSearchChange = (value: string) => {
    if (value.trim() === searchTerm) return;

    writeParams({ q: value, status, page: 1 });
  };

  const handleStatusChange = (value: string) => {
    const nextStatus = parseKycFilter(value);
    if (nextStatus === status) return;

    writeParams({ q: searchTerm, status: nextStatus, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({ q: searchTerm, status, page: Math.max(1, nextPage) });
  };

  const clearFilters = () => {
    writeParams({ q: "", status: "pending", page: 1 });
  };

  const showAll = () => {
    writeParams({ q: "", status: "all", page: 1 });
  };

  const emptyCopy =
    searchTerm !== ""
      ? {
          title: "Không tìm thấy hồ sơ phù hợp",
          description:
            "Không có hồ sơ chủ trọ nào khớp với từ khoá và bộ lọc hiện tại.",
        }
      : EMPTY_COPY[status];

  const columns: DataTableColumn<AdminLandlordListItem>[] = [
    {
      key: "user",
      header: "Người dùng",
      width: "24%",
      cell: (application) => (
        <div className="flex min-w-0 items-center gap-3">
          <Avatar src={null} name={application.fullName} size="md" />
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {application.fullName === ""
                ? "Chưa có tên"
                : application.fullName}
            </p>
            <p className="font-mono text-xs text-muted-foreground">
              #{application.userId}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "contact",
      header: "Liên hệ",
      width: "22%",
      cell: (application) => (
        <div className="min-w-0 space-y-1 text-xs">
          <div className="flex items-center gap-1.5 text-foreground">
            <span className="truncate">{application.phone}</span>
            {application.phoneVerifiedAt !== null ? <VerifiedMark /> : null}
          </div>
          <p className="truncate text-muted-foreground">
            {application.email ?? "Chưa có email"}
          </p>
        </div>
      ),
    },
    {
      key: "kycStatus",
      header: "KYC",
      cell: (application) => (
        <StatusBadge domain="landlord_kyc" status={application.kycStatus} />
      ),
    },
    {
      key: "submittedAt",
      header: "Gửi lúc",
      cell: (application) => (
        <DateTimeText
          value={application.submittedAt}
          className="whitespace-nowrap text-xs text-muted-foreground"
        />
      ),
    },
    {
      key: "reviewedAt",
      header: "Xử lý lúc",
      hideBelow: "md",
      cell: (application) =>
        application.reviewedAt === null ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <DateTimeText
            value={application.reviewedAt}
            className="whitespace-nowrap text-xs text-muted-foreground"
          />
        ),
    },
    {
      key: "rejectReason",
      header: "Lý do",
      hideBelow: "lg",
      cell: (application) =>
        application.rejectReason === null ||
        application.rejectReason.trim() === "" ? (
          <span className="text-muted-foreground">—</span>
        ) : (
          <span
            className="block max-w-[180px] truncate text-xs text-muted-foreground"
            title={application.rejectReason}
          >
            {application.rejectReason}
          </span>
        ),
    },
    {
      key: "view",
      header: <span className="sr-only">Xem chi tiết</span>,
      align: "right",
      hideBelow: "md",
      width: "44px",
      cell: () => (
        <ChevronRight
          className="ml-auto size-4 text-muted-foreground"
          aria-hidden
        />
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title="Hồ sơ chủ trọ"
        description="Duyệt hồ sơ định danh trước khi chủ trọ đăng nhà."
      />

      <FilterBar
        onReset={hasActiveFilters ? clearFilters : undefined}
        resetLabel="Xoá bộ lọc"
      >
        <Tabs
          variant="pill"
          ariaLabel="Lọc hồ sơ chủ trọ theo trạng thái KYC"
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
          ariaLabel="Tìm hồ sơ chủ trọ theo tên, số điện thoại hoặc email"
          debounceMs={300}
          className="sm:ml-auto"
        />
      </FilterBar>

      {query.isError ? (
        <ErrorState
          title="Không thể tải danh sách hồ sơ chủ trọ"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(application) => application.userId}
            loading={query.isPending}
            skeletonRows={8}
            onRowClick={(application) =>
              navigate(`/landlord-applications/${application.userId}`)
            }
            ariaLabel="Danh sách hồ sơ chủ trọ"
            empty={
              <EmptyState
                icon={<ClipboardCheck className="size-5" strokeWidth={1.8} />}
                title={emptyCopy.title}
                description={emptyCopy.description}
                action={
                  status !== "all" || searchTerm !== "" ? (
                    <Button variant="outline" size="sm" onClick={showAll}>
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
              itemLabel="hồ sơ"
            />
          ) : null}
        </>
      )}
    </div>
  );
}
