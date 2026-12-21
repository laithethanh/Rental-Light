import {
  HOUSE_LISTING_STATUSES,
  type AdminHouseListItem,
  type House,
  type HouseListingStatus,
} from "@repo/types";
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
  StatusBadge,
  Tabs,
  type DataTableColumn,
} from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { Building2, ChevronRight } from "lucide-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { adminPropertyApi } from "../lib/admin-property-api";
import { adminKeys } from "../lib/query-keys";

const PAGE_SIZE = 20;

type HouseTab = "all" | HouseListingStatus;
type HouseRow = AdminHouseListItem & { roomsCount?: number };

const STATUS_TABS: ReadonlyArray<{ value: HouseTab; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "pending_review", label: "Chờ duyệt" },
  { value: "published", label: "Đã đăng" },
  { value: "hidden", label: "Đã ẩn" },
  { value: "rejected", label: "Bị từ chối" },
  { value: "draft", label: "Nháp" },
];

const EMPTY_COPY: Record<HouseTab, { title: string; description: string }> = {
  all: {
    title: "Chưa có nhà nào",
    description: "Chưa có nhà nào được tạo trong hệ thống.",
  },
  pending_review: {
    title: "Không có nhà chờ duyệt",
    description: "Tất cả nhà đã gửi duyệt đã được xử lý.",
  },
  published: {
    title: "Không có nhà đã đăng",
    description: "Chưa có nhà nào đang hiển thị công khai.",
  },
  hidden: {
    title: "Không có nhà đã ẩn",
    description: "Chưa có nhà nào bị ẩn khỏi trang công khai.",
  },
  rejected: {
    title: "Không có nhà bị từ chối",
    description: "Chưa có nhà nào bị từ chối.",
  },
  draft: {
    title: "Không có nhà nháp",
    description: "Chưa có nhà nào ở trạng thái nháp.",
  },
};

const isHouseListingStatus = (value: string): value is HouseListingStatus =>
  (HOUSE_LISTING_STATUSES as readonly string[]).includes(value);

const parseHouseTab = (value: string | null): HouseTab => {
  if (value === "all") return "all";

  return value !== null && isHouseListingStatus(value)
    ? value
    : "pending_review";
};

const parsePage = (value: string | null): number => {
  if (value === null) return 1;

  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
};

const formatLocationLine = (house: House): string =>
  [house.wardName, house.districtName, house.provinceName]
    .map((part) => part?.trim() ?? "")
    .filter((part) => part !== "")
    .join(", ");

export function HousesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const status = parseHouseTab(searchParams.get("status"));
  const province = searchParams.get("province") ?? "";
  const page = parsePage(searchParams.get("page"));
  const searchTerm = q.trim();
  const provinceTerm = province.trim();
  const hasTextFilters = searchTerm !== "" || provinceTerm !== "";
  const hasActiveFilters = hasTextFilters || status !== "pending_review";

  const writeParams = (next: {
    q: string;
    status: HouseTab;
    province: string;
    page: number;
  }) => {
    const params = new URLSearchParams();
    const nextQ = next.q.trim();
    const nextProvince = next.province.trim();

    if (next.status !== "pending_review") params.set("status", next.status);
    if (nextQ !== "") params.set("q", nextQ);
    if (nextProvince !== "") params.set("province", nextProvince);
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const baseParams = {
    page,
    limit: PAGE_SIZE,
    search: searchTerm === "" ? undefined : searchTerm,
    provinceName: provinceTerm === "" ? undefined : provinceTerm,
  };
  const queryKeyParams =
    status === "pending_review"
      ? { ...baseParams, endpoint: "pending-review" }
      : {
          ...baseParams,
          listingStatus: status === "all" ? undefined : status,
        };

  const query = useQuery({
    queryKey: adminKeys.houses(queryKeyParams),
    queryFn: () =>
      status === "pending_review"
        ? adminPropertyApi.listPendingHouses(baseParams)
        : adminPropertyApi.listHouses({
            ...baseParams,
            listingStatus: status === "all" ? undefined : status,
          }),
  });

  const items: readonly HouseRow[] = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const handleSearchChange = (value: string) => {
    if (value.trim() === searchTerm) return;

    writeParams({ q: value, status, province, page: 1 });
  };

  const handleProvinceChange = (value: string) => {
    if (value.trim() === provinceTerm) return;

    writeParams({ q, status, province: value, page: 1 });
  };

  const handleStatusChange = (value: string) => {
    const nextStatus = parseHouseTab(value);
    if (nextStatus === status) return;

    writeParams({ q, status: nextStatus, province, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({
      q,
      status,
      province,
      page: Math.max(1, nextPage),
    });
  };

  const clearFilters = () => {
    writeParams({ q: "", status: "pending_review", province: "", page: 1 });
  };

  const showAll = () => {
    writeParams({ q: "", status: "all", province: "", page: 1 });
  };

  const emptyCopy = hasTextFilters
    ? {
        title: "Không tìm thấy nhà phù hợp",
        description:
          "Không có nhà nào khớp với từ khóa và bộ lọc hiện tại.",
      }
    : EMPTY_COPY[status];

  const columns: DataTableColumn<HouseRow>[] = [
    {
      key: "house",
      header: "Nhà",
      width: "28%",
      cell: (house) => (
        <div className="flex min-w-0 items-center gap-3">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-lg bg-admin-accent-soft text-admin-accent-strong"
            aria-hidden
          >
            <Building2 className="size-4" strokeWidth={1.9} />
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-foreground">
              {house.name}
            </p>
            <p className="font-mono text-xs text-muted-foreground">
              #{house.id}
              {house.roomsCount !== undefined
                ? ` · ${house.roomsCount} phòng`
                : ""}
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "address",
      header: "Địa chỉ",
      width: "28%",
      cell: (house) => {
        const locationLine = formatLocationLine(house);

        return (
          <div className="min-w-0 space-y-0.5">
            <p
              className="truncate font-medium text-foreground"
              title={house.address}
            >
              {house.address}
            </p>
            {locationLine !== "" ? (
              <p
                className="truncate text-xs text-muted-foreground"
                title={locationLine}
              >
                {locationLine}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "landlord",
      header: "Chủ trọ",
      width: "180px",
      cell: (house) => {
        const landlordName =
          house.landlord?.fullName ?? `Người dùng #${house.landlordId}`;

        return (
          <Link
            to={`/users/${house.landlordId}`}
            title={landlordName}
            className="block max-w-[180px] rounded-sm hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <p className="truncate font-medium text-foreground">
              {landlordName}
            </p>
            <p className="font-mono text-[11px] text-muted-foreground">
              #{house.landlordId}
              {house.landlord?.phone !== undefined &&
              house.landlord?.phone !== null
                ? ` · ${house.landlord.phone}`
                : ""}
            </p>
          </Link>
        );
      },
    },
    {
      key: "listingStatus",
      header: "Trạng thái",
      cell: (house) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge domain="listing" status={house.listingStatus} />
          {house.listingStatus === "hidden" && house.hiddenByAdmin ? (
            <span className="text-[11px] text-muted-foreground">
              Ẩn bởi quản trị viên
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "createdAt",
      header: "Gửi lúc",
      cell: (house) => (
        <DateTimeText
          value={house.createdAt}
          className="text-xs text-muted-foreground"
        />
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
        title="Duyệt nhà"
        description="Nhà do chủ trọ gửi lên trước khi hiển thị công khai."
      />

      <Tabs
        variant="underline"
        ariaLabel="Lọc nhà theo trạng thái hiển thị"
        items={STATUS_TABS.map((tab) => ({
          value: tab.value,
          label: tab.label,
        }))}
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
          placeholder="Tên hoặc địa chỉ nhà…"
          ariaLabel="Tìm nhà theo tên hoặc địa chỉ"
          debounceMs={300}
          className="sm:ml-auto"
        />
        <div
          title="Lọc theo tên tỉnh/thành phố (khớp chính xác). Danh mục tỉnh/thành sẽ có trong tương lai."
          className="w-full sm:w-60"
        >
          <SearchInput
            value={province}
            onChange={handleProvinceChange}
            placeholder="Tỉnh/Thành phố…"
            ariaLabel="Lọc nhà theo tỉnh hoặc thành phố"
            debounceMs={300}
            className="w-full sm:max-w-none"
          />
        </div>
      </FilterBar>

      {query.isError ? (
        <ErrorState
          title="Không thể tải danh sách nhà"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(house) => house.id}
            loading={query.isPending}
            skeletonRows={8}
            onRowClick={(house) => navigate(`/houses/${house.id}`)}
            ariaLabel="Danh sách nhà"
            empty={
              <EmptyState
                icon={<Building2 className="size-5" strokeWidth={1.8} />}
                title={emptyCopy.title}
                description={emptyCopy.description}
                action={
                  hasTextFilters ? (
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      Xoá bộ lọc
                    </Button>
                  ) : status !== "all" ? (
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
              itemLabel="nhà"
            />
          ) : null}
        </>
      )}
    </div>
  );
}
