import {
  categoryLabel,
  formatArea,
  formatMoney,
  LISTING_CATEGORY_META,
  tierLabel,
} from "@repo/formatters";
import {
  PERMISSION_CODES,
  type ListingCategory,
  type ListingStatus,
  type MyListing,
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
  Select,
  StatusBadge,
  Tabs,
  cn,
  type DataTableColumn,
  type TabItem,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronRight,
  EyeOff,
  LayoutList,
  RotateCcw,
  X,
} from "lucide-react";
import {
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { EntitySearchSelect } from "../components/entity-search-select";
import { ListingConfirmDialog } from "../components/listings/listing-confirm-dialog";
import { ListingReasonDialog } from "../components/listings/listing-reason-dialog";
import {
  getAdminUserOption,
  searchAdminUsers,
} from "../lib/entity-picker";
import { LISTING_CATEGORY_ICONS } from "../lib/listing-category-icons";
import { listingApi } from "../lib/listing-api";
import { adminKeys } from "../lib/query-keys";

const PAGE_SIZE = 20;
const DEFAULT_TAB: ListingTab = "pending_review";

const LISTING_STATUS_VALUES: readonly ListingStatus[] = [
  "draft",
  "pending_payment",
  "pending_review",
  "published",
  "expired",
  "rejected",
  "hidden",
  "canceled",
];

const LISTING_TABS: ReadonlyArray<{ value: ListingTab; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "pending_review", label: "Chờ duyệt" },
  { value: "published", label: "Đã đăng" },
  { value: "rejected", label: "Bị từ chối" },
  { value: "hidden", label: "Đã ẩn" },
  { value: "expired", label: "Hết hạn" },
];

const EMPTY_COPY: Record<ListingTab, { title: string; description: string }> = {
  all: {
    title: "Chưa có tin đăng nào",
    description: "Tin đăng của chủ trọ sẽ xuất hiện ở đây khi được tạo.",
  },
  draft: {
    title: "Không có tin nháp",
    description: "Chưa có tin đăng nào đang ở trạng thái nháp.",
  },
  pending_payment: {
    title: "Không có tin chờ thanh toán",
    description: "Chưa có tin đăng nào đang chờ thanh toán gói đăng tin.",
  },
  pending_review: {
    title: "Không có tin chờ duyệt",
    description: "Tất cả tin đã gửi duyệt đã được xử lý.",
  },
  published: {
    title: "Không có tin đã đăng",
    description: "Chưa có tin nào đang hiển thị công khai.",
  },
  rejected: {
    title: "Không có tin bị từ chối",
    description: "Chưa có tin nào bị từ chối.",
  },
  hidden: {
    title: "Không có tin đã ẩn",
    description: "Chưa có tin nào bị ẩn khỏi trang công khai.",
  },
  expired: {
    title: "Không có tin hết hạn",
    description: "Chưa có tin nào hết hạn đăng.",
  },
  canceled: {
    title: "Không có tin đã hủy",
    description: "Chưa có tin nào bị hủy.",
  },
};

type ListingTab = "all" | ListingStatus;
type ListingDialogKind = "approve" | "reject" | "hide" | "restore";

interface ListingDialogState {
  kind: ListingDialogKind;
  listing: MyListing;
}

const DESTRUCTIVE_OUTLINE_CLASS =
  "border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/30";

const isListingStatus = (value: string): value is ListingStatus =>
  (LISTING_STATUS_VALUES as readonly string[]).includes(value);

const parseListingTab = (value: string | null): ListingTab => {
  if (value === "all") return "all";

  return value !== null && isListingStatus(value) ? value : DEFAULT_TAB;
};

const parseCategory = (value: string | null): ListingCategory | "" => {
  if (value === null) return "";

  return LISTING_CATEGORY_META.some((item) => item.value === value)
    ? (value as ListingCategory)
    : "";
};

const parseUserId = (value: string | null): number | undefined => {
  if (value === null || !/^[1-9]\d*$/.test(value)) return undefined;

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) ? parsed : undefined;
};

const parsePage = (value: string | null): number => {
  if (value === null) return 1;

  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
};

const stopRowActivation = (
  event: ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLElement>,
) => {
  event.stopPropagation();
};

export function ListingsPage() {
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const q = searchParams.get("q") ?? "";
  const status = parseListingTab(searchParams.get("status"));
  const category = parseCategory(searchParams.get("category"));
  const userId = parseUserId(searchParams.get("userId"));
  const page = parsePage(searchParams.get("page"));
  const searchTerm = q.trim().slice(0, 200);
  const canModerate = permissions.has(PERMISSION_CODES.LISTING_MODERATE);
  const canViewUsers = permissions.has(PERMISSION_CODES.ACCOUNTS_VIEW);

  const [dialogState, setDialogState] = useState<ListingDialogState | null>(
    null,
  );

  const writeParams = (next: {
    q: string;
    status: ListingTab;
    category: ListingCategory | "";
    userId: number | null;
    page: number;
  }) => {
    const params = new URLSearchParams();
    const nextQ = next.q.trim();

    if (next.status !== DEFAULT_TAB) params.set("status", next.status);
    if (next.category !== "") params.set("category", next.category);
    if (nextQ !== "") params.set("q", nextQ);
    if (next.userId !== null) params.set("userId", String(next.userId));
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const currentParams = {
    q,
    status,
    category,
    userId: userId ?? null,
  };

  const queryParams = {
    page,
    limit: PAGE_SIZE,
    status: status === "all" ? undefined : status,
    category: category === "" ? undefined : category,
    search: searchTerm === "" ? undefined : searchTerm,
    userId,
  };

  const query = useQuery({
    queryKey: adminKeys.listings(queryParams),
    queryFn: () => listingApi.listAdmin(queryParams),
    placeholderData: keepPreviousData,
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const hasFilterInputs =
    searchTerm !== "" || category !== "" || userId !== undefined;
  const hasActiveFilters = hasFilterInputs || status !== DEFAULT_TAB;

  const clearFilters = () => {
    writeParams({
      q: "",
      status: DEFAULT_TAB,
      category: "",
      userId: null,
      page: 1,
    });
  };

  const handleSearchChange = (value: string) => {
    if (value.trim().slice(0, 200) === searchTerm) return;

    writeParams({ ...currentParams, q: value.slice(0, 200), page: 1 });
  };

  const handleCategoryChange = (value: string) => {
    const nextCategory = parseCategory(value === "" ? null : value);

    if (nextCategory === category) return;

    writeParams({ ...currentParams, category: nextCategory, page: 1 });
  };

  const handleUserIdCommit = (nextUserId: number | undefined) => {
    if ((nextUserId ?? null) === (userId ?? null)) return;

    writeParams({ ...currentParams, userId: nextUserId ?? null, page: 1 });
  };

  const handleStatusChange = (value: string) => {
    const nextStatus = parseListingTab(value);

    if (nextStatus === status) return;

    writeParams({ ...currentParams, status: nextStatus, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({ ...currentParams, page: Math.max(1, nextPage) });
  };

  const openDialog = (
    event: ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLElement>,
    kind: ListingDialogKind,
    listing: MyListing,
  ) => {
    stopRowActivation(event);
    setDialogState({ kind, listing });
  };

  const renderActions = (listing: MyListing) => {
    const buttons: ReactNode[] = [];

    if (canModerate && listing.status === "pending_review") {
      buttons.push(
        <Button
          key="reject"
          variant="outline"
          size="sm"
          leftIcon={<X className="size-3.5" aria-hidden />}
          className={DESTRUCTIVE_OUTLINE_CLASS}
          onClick={(event) => openDialog(event, "reject", listing)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.stopPropagation();
            }
          }}
        >
          Từ chối
        </Button>,
        <Button
          key="approve"
          variant="primary"
          size="sm"
          leftIcon={<CheckCircle2 className="size-3.5" aria-hidden />}
          onClick={(event) => openDialog(event, "approve", listing)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.stopPropagation();
            }
          }}
        >
          Duyệt
        </Button>,
      );
    } else if (
      canModerate &&
      (listing.status === "published" || listing.status === "expired")
    ) {
      buttons.push(
        <Button
          key="hide"
          variant="outline"
          size="sm"
          leftIcon={<EyeOff className="size-3.5" aria-hidden />}
          className={DESTRUCTIVE_OUTLINE_CLASS}
          onClick={(event) => openDialog(event, "hide", listing)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.stopPropagation();
            }
          }}
        >
          Ẩn
        </Button>,
      );
    } else if (
      canModerate &&
      listing.status === "hidden" &&
      listing.hiddenByAdmin
    ) {
      buttons.push(
        <Button
          key="restore"
          variant="primary"
          size="sm"
          leftIcon={<RotateCcw className="size-3.5" aria-hidden />}
          onClick={(event) => openDialog(event, "restore", listing)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.stopPropagation();
            }
          }}
        >
          Bỏ ẩn
        </Button>,
      );
    }

    if (buttons.length === 0) {
      return (
        <ChevronRight
          className="ml-auto size-4 text-muted-foreground"
          aria-hidden
        />
      );
    }

    return (
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {buttons}
      </div>
    );
  };

  const columns: DataTableColumn<MyListing>[] = [
    {
      key: "listing",
      header: "Tin đăng",
      width: "30%",
      cell: (listing) => {
        const CategoryIcon = LISTING_CATEGORY_ICONS[listing.category];
        const categoryName = categoryLabel(listing.category);
        const metaLine = [
          listing.address,
          listing.area !== null ? formatArea(listing.area) : null,
        ]
          .filter((part): part is string => part !== null && part.trim() !== "")
          .join(" · ");

        return (
          <div className="flex min-w-0 items-center gap-3">
            <span
              title={categoryName}
              className="grid size-9 shrink-0 place-items-center rounded-lg bg-admin-accent-soft text-admin-accent-strong"
            >
              <CategoryIcon
                className="size-4"
                strokeWidth={1.9}
                aria-hidden
              />
            </span>
            <div className="min-w-0">
              <p
                className="line-clamp-2 font-medium text-foreground"
                title={listing.title}
              >
                {listing.title}
              </p>
              <p
                className="truncate text-xs text-muted-foreground"
                title={metaLine}
              >
                {metaLine}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: "poster",
      header: "Người đăng",
      width: "170px",
      cell: (listing) => {
        const posterName =
          listing.poster?.fullName ?? `Người dùng #${listing.userId}`;
        const content = (
          <>
            <span className="block truncate font-medium text-foreground">
              {posterName}
            </span>
            <span className="block font-mono text-[11px] text-muted-foreground">
              #{listing.userId}
              {listing.poster?.phone !== undefined &&
              listing.poster?.phone !== null
                ? ` · ${listing.poster.phone}`
                : ""}
            </span>
          </>
        );

        return canViewUsers ? (
          <Link
            to={`/users/${listing.userId}`}
            title={posterName}
            onClick={(event) => event.stopPropagation()}
            className="block max-w-[170px] rounded-sm hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {content}
          </Link>
        ) : (
          <span className="block max-w-[170px]">{content}</span>
        );
      },
    },
    {
      key: "price",
      header: "Giá / Cọc",
      width: "150px",
      cell: (listing) => (
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium whitespace-nowrap text-foreground tabular-nums">
            {formatMoney(listing.price)}
          </p>
          {listing.depositAmount !== null ? (
            <p className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
              Cọc {formatMoney(listing.depositAmount)}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "package",
      header: "Gói",
      width: "96px",
      cell: (listing) => (
        <div className="space-y-1">
          <span
            className={cn(
              "inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold",
              listing.tier === "vip"
                ? "bg-status-indigo-bg text-status-indigo-fg"
                : "bg-status-gray-bg text-status-gray-fg",
            )}
          >
            {tierLabel(listing.tier)}
          </span>
          {listing.packageId !== null ? (
            <p className="font-mono text-[11px] text-muted-foreground">
              #{listing.packageId}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      width: "140px",
      cell: (listing) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge domain="listing" status={listing.status} />
          {listing.status === "hidden" ? (
            <span className="text-[11px] text-muted-foreground">
              {listing.hiddenByAdmin
                ? "Ẩn bởi quản trị viên"
                : "Chủ tin tự ẩn"}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: "expiresAt",
      header: "Hết hạn",
      width: "112px",
      cell: (listing) => (
        <DateTimeText
          value={listing.expiresAt}
          mode="date"
          className="text-xs text-muted-foreground"
        />
      ),
    },
    {
      key: "actions",
      header: "Thao tác",
      align: "right",
      cell: renderActions,
    },
  ];

  const emptyCopy = hasFilterInputs
    ? {
        title: "Không tìm thấy tin đăng phù hợp",
        description:
          "Không có tin đăng nào khớp với từ khóa và bộ lọc hiện tại.",
      }
    : EMPTY_COPY[status];

  const tabs: TabItem[] = LISTING_TABS.map((tab) => ({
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
        title="Duyệt tin đăng"
        description="Duyệt tin mới và xử lý tin vi phạm."
      />

      <Tabs
        variant="underline"
        ariaLabel="Lọc tin đăng theo trạng thái"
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
          placeholder="Tiêu đề / địa chỉ…"
          ariaLabel="Tìm tin đăng theo tiêu đề hoặc địa chỉ"
          debounceMs={300}
          className="sm:ml-auto"
        />
        <Select
          aria-label="Lọc theo loại tin"
          value={category}
          onChange={(event) => handleCategoryChange(event.target.value)}
          className="h-9 w-full shrink-0 text-sm sm:w-44"
        >
          <option value="">Tất cả loại tin</option>
          {LISTING_CATEGORY_META.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </Select>
        <EntitySearchSelect
          id="listing-filter-user-id"
          label="Lọc theo người đăng"
          placeholder="Chọn người đăng"
          searchPlaceholder="Tìm theo tên, SĐT hoặc email…"
          clearLabel="Tất cả người đăng"
          value={userId}
          className="sm:w-56"
          onChange={handleUserIdCommit}
          queryKey={(search) =>
            adminKeys.users({ picker: true, page: 1, limit: 20, search })
          }
          loadOptions={searchAdminUsers}
          resolveSelected={getAdminUserOption}
        />
      </FilterBar>

      {query.isError ? (
        <ErrorState
          title="Không thể tải danh sách tin đăng"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(listing) => listing.id}
            loading={query.isPending}
            skeletonRows={8}
            onRowClick={(listing) => navigate(`/listings/${listing.id}`)}
            ariaLabel="Danh sách tin đăng"
            empty={
              <EmptyState
                icon={<LayoutList className="size-5" strokeWidth={1.8} />}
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
              itemLabel="tin đăng"
            />
          ) : null}
        </>
      )}

      {dialogState !== null &&
      (dialogState.kind === "approve" || dialogState.kind === "restore") ? (
        <ListingConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDialogState(null);
          }}
          listingId={dialogState.listing.id}
          listingTitle={dialogState.listing.title}
          kind={dialogState.kind}
          packageId={dialogState.listing.packageId}
          category={dialogState.listing.category}
        />
      ) : null}

      {dialogState !== null &&
      (dialogState.kind === "reject" || dialogState.kind === "hide") ? (
        <ListingReasonDialog
          open
          onOpenChange={(open) => {
            if (!open) setDialogState(null);
          }}
          listingId={dialogState.listing.id}
          listingTitle={dialogState.listing.title}
          kind={dialogState.kind}
        />
      ) : null}
    </div>
  );
}
