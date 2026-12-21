import type { AdminListingOrder } from "@repo/api-client";
import {
  formatPercent,
  LISTING_ORDER_TYPE_LABELS,
  listingOrderTypeLabel,
} from "@repo/formatters";
import {
  PERMISSION_CODES,
  type ListingOrderType,
} from "@repo/types";
import {
  Button,
  DataTable,
  DateTimeText,
  EmptyState,
  ErrorState,
  FilterBar,
  IconButton,
  KeyValueList,
  MoneyText,
  PageHeader,
  Pagination,
  SearchInput,
  Select,
  StatusBadge,
  Tabs,
  type DataTableColumn,
  type KeyValueItem,
  type TabItem,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronRight,
  FileText,
} from "lucide-react";
import {
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ListingTierBadge } from "../components/listing-tier-badge";
import { listingApi } from "../lib/listing-api";
import { adminKeys } from "../lib/query-keys";

const PAGE_SIZE = 20;

type OrderStatus = AdminListingOrder["status"];
type OrderStatusTab = "all" | OrderStatus;

const ORDER_STATUS_VALUES: readonly OrderStatus[] = [
  "pending",
  "success",
  "failed",
  "canceled",
];

const ORDER_TYPE_VALUES: readonly ListingOrderType[] = [
  "new",
  "renew",
  "boost",
];

const STATUS_TABS: ReadonlyArray<{ value: OrderStatusTab; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "pending", label: "Chờ thanh toán" },
  { value: "success", label: "Thành công" },
  { value: "failed", label: "Thất bại" },
  { value: "canceled", label: "Đã hủy" },
];

const parseStatus = (value: string | null): OrderStatusTab =>
  value !== null && (ORDER_STATUS_VALUES as readonly string[]).includes(value)
    ? (value as OrderStatus)
    : "all";

const parseOrderType = (value: string | null): ListingOrderType | "" =>
  value !== null && (ORDER_TYPE_VALUES as readonly string[]).includes(value)
    ? (value as ListingOrderType)
    : "";

const parsePage = (value: string | null): number => {
  if (value === null) return 1;

  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
};

const stopRowActivation = (event: ReactMouseEvent<HTMLElement>) => {
  event.stopPropagation();
};

const stopRowActivationOnKey = (
  event: ReactKeyboardEvent<HTMLElement>,
) => {
  if (event.key === "Enter" || event.key === " ") {
    event.stopPropagation();
  }
};

export function AdminOrdersPage() {
  const permissions = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<number>>(
    () => new Set(),
  );

  const q = searchParams.get("q") ?? "";
  const status = parseStatus(searchParams.get("status"));
  const orderType = parseOrderType(searchParams.get("orderType"));
  const page = parsePage(searchParams.get("page"));
  const searchTerm = q.trim().slice(0, 200);

  const canModerate = permissions.has(PERMISSION_CODES.LISTING_MODERATE);
  const canViewUsers = permissions.has(PERMISSION_CODES.ACCOUNTS_VIEW);

  const writeParams = (next: {
    q: string;
    status: OrderStatusTab;
    orderType: ListingOrderType | "";
    page: number;
  }) => {
    const params = new URLSearchParams();
    const nextQ = next.q.trim().slice(0, 200);

    if (next.status !== "all") params.set("status", next.status);
    if (next.orderType !== "") params.set("orderType", next.orderType);
    if (nextQ !== "") params.set("q", nextQ);
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const currentParams = { q, status, orderType };

  const queryParams = {
    page,
    limit: PAGE_SIZE,
    status: status === "all" ? undefined : status,
    orderType: orderType === "" ? undefined : orderType,
    search: searchTerm === "" ? undefined : searchTerm,
  };

  const query = useQuery({
    queryKey: adminKeys.orders(queryParams),
    queryFn: () => listingApi.listAdminOrders(queryParams),
    placeholderData: keepPreviousData,
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;
  const hasActiveFilters =
    status !== "all" || orderType !== "" || searchTerm !== "";

  const clearFilters = () => {
    writeParams({ q: "", status: "all", orderType: "", page: 1 });
  };

  const handleSearchChange = (value: string) => {
    if (value.trim().slice(0, 200) === searchTerm) return;

    writeParams({ ...currentParams, q: value.slice(0, 200), page: 1 });
  };

  const handleStatusChange = (value: string) => {
    const nextStatus = parseStatus(value);
    if (nextStatus === status) return;

    writeParams({ ...currentParams, status: nextStatus, page: 1 });
  };

  const handleOrderTypeChange = (value: string) => {
    const nextOrderType = parseOrderType(value === "" ? null : value);
    if (nextOrderType === orderType) return;

    writeParams({ ...currentParams, orderType: nextOrderType, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({ ...currentParams, page: Math.max(1, nextPage) });
  };

  const toggleExpanded = (orderId: number) => {
    setExpandedIds((current) => {
      const next = new Set(current);

      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }

      return next;
    });
  };

  const columns: DataTableColumn<AdminListingOrder>[] = [
    {
      key: "expand",
      header: <span className="sr-only">Chi tiết</span>,
      width: "44px",
      cell: (order) => {
        const expanded = expandedIds.has(order.id);

        return (
          <IconButton
            size="sm"
            variant="ghost"
            label={
              expanded
                ? `Thu gọn chi tiết đơn ${order.orderCode}`
                : `Xem chi tiết đơn ${order.orderCode}`
            }
            aria-expanded={expanded}
            icon={
              expanded ? (
                <ChevronDown aria-hidden />
              ) : (
                <ChevronRight aria-hidden />
              )
            }
            onClick={(event) => {
              event.stopPropagation();
              toggleExpanded(order.id);
            }}
            onKeyDown={stopRowActivationOnKey}
          />
        );
      },
    },
    {
      key: "orderCode",
      header: "Mã đơn",
      width: "148px",
      cell: (order) => (
        <span className="font-mono text-xs whitespace-nowrap text-foreground">
          {order.orderCode}
        </span>
      ),
    },
    {
      key: "listing",
      header: "Tin đăng",
      width: "26%",
      cell: (order) => {
        const title = order.listing?.title ?? `#${order.listingId}`;

        return (
          <div className="min-w-0 max-w-[280px]">
            {canModerate ? (
              <Link
                to={`/listings/${order.listingId}`}
                title={order.listing?.title ?? title}
                onClick={stopRowActivation}
                onKeyDown={stopRowActivationOnKey}
                className="line-clamp-2 rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {title}
              </Link>
            ) : (
              <p
                title={order.listing?.title ?? title}
                className={
                  order.listing !== null
                    ? "line-clamp-2 font-medium text-foreground"
                    : "line-clamp-2 font-medium text-muted-foreground"
                }
              >
                {title}
              </p>
            )}
            <p className="font-mono text-[11px] text-muted-foreground">
              #{order.listingId}
            </p>
          </div>
        );
      },
    },
    {
      key: "buyer",
      header: "Người mua",
      width: "180px",
      cell: (order) => {
        const buyerName = order.buyer?.fullName ?? `Người dùng #${order.userId}`;
        const contact = order.buyer?.phone ?? order.buyer?.email ?? null;
        const content = (
          <div className="min-w-0 max-w-[180px]">
            <p
              className={
                order.buyer !== null
                  ? "truncate font-medium text-foreground"
                  : "truncate font-medium text-muted-foreground"
              }
              title={buyerName}
            >
              {buyerName}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {contact ?? `#${order.userId}`}
            </p>
          </div>
        );

        return canViewUsers ? (
          <Link
            to={`/users/${order.userId}`}
            onClick={stopRowActivation}
            onKeyDown={stopRowActivationOnKey}
            className="block rounded-sm hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {content}
          </Link>
        ) : (
          content
        );
      },
    },
    {
      key: "orderType",
      header: "Loại",
      width: "104px",
      cell: (order) => (
        <div className="space-y-0.5">
          <p className="text-sm text-foreground">
            {listingOrderTypeLabel(order.orderType)}
          </p>
          {order.orderType === "boost" && order.boostDays !== null ? (
            <p className="text-[11px] text-muted-foreground">
              {order.boostDays} ngày
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "package",
      header: "Gói",
      width: "190px",
      cell: (order) => (
        <div className="min-w-0 max-w-[190px] space-y-1">
          <p
            className={
              order.package !== null
                ? "truncate font-medium text-foreground"
                : "truncate font-medium text-muted-foreground"
            }
            title={order.package?.name ?? `#${order.packageId}`}
          >
            {order.package?.name ?? `#${order.packageId}`}
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <ListingTierBadge tier={order.tier} />
            {order.package !== null ? (
              <span className="font-mono text-[11px] text-muted-foreground">
                {order.package.code}
              </span>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: "totalAmount",
      header: "Tổng tiền",
      align: "right",
      width: "132px",
      cell: (order) => <MoneyText value={order.totalAmount} />,
    },
    {
      key: "status",
      header: "Trạng thái",
      width: "132px",
      cell: (order) => (
        <StatusBadge domain="listing_order" status={order.status} />
      ),
    },
    {
      key: "createdAt",
      header: "Tạo lúc",
      width: "112px",
      cell: (order) => (
        <DateTimeText
          value={order.createdAt}
          mode="date"
          className="text-xs text-muted-foreground"
        />
      ),
    },
    {
      key: "expiresAt",
      header: "Hết hạn",
      width: "112px",
      cell: (order) => (
        <DateTimeText
          value={order.expiresAt}
          mode="date"
          className="text-xs text-muted-foreground"
        />
      ),
    },
  ];

  const renderExpandedRow = (order: AdminListingOrder) => {
    const detailItems: KeyValueItem[] = [
      {
        label: "Giá gói",
        value: <MoneyText value={order.amount} />,
      },
      {
        label: "VAT",
        value: formatPercent(order.vatPercent),
      },
      {
        label: "Tiền VAT",
        value: <MoneyText value={order.vatAmount} />,
      },
      {
        label: "Tổng thanh toán",
        value: <MoneyText value={order.totalAmount} />,
      },
      {
        label: "Thời hạn gói",
        value: `${order.durationDays} ngày`,
      },
      {
        label: "Cổng thanh toán",
        value: order.provider.toUpperCase(),
      },
      {
        label: "Thanh toán lúc",
        value:
          order.paidAt === null ? null : (
            <DateTimeText value={order.paidAt} />
          ),
      },
      {
        label: "Mã tin đăng",
        value: order.listing !== null
          ? `${order.listing.title} (#${order.listingId})`
          : `#${order.listingId}`,
      },
      {
        label: "Gói",
        value: order.package !== null
          ? `${order.package.name} (#${order.packageId})`
          : `#${order.packageId}`,
      },
    ];

    return (
      <KeyValueList
        items={detailItems}
        columns={2}
        className="sm:grid-cols-2 lg:grid-cols-3"
      />
    );
  };

  const tabs: TabItem[] = STATUS_TABS.map((tab) => ({
    value: tab.value,
    label: tab.label,
  }));

  return (
    <div>
      <PageHeader
        title="Đơn đăng tin"
        description="Lịch sử mua gói, gia hạn và đẩy tin."
      />

      <Tabs
        variant="underline"
        ariaLabel="Lọc đơn đăng tin theo trạng thái"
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
          placeholder="Mã đơn hoặc tiêu đề tin…"
          ariaLabel="Tìm đơn theo mã đơn hoặc tiêu đề tin"
          debounceMs={300}
          className="sm:ml-auto"
        />
        <Select
          aria-label="Lọc theo loại đơn"
          value={orderType}
          onChange={(event) => handleOrderTypeChange(event.target.value)}
          className="h-9 w-full shrink-0 text-sm sm:w-48"
        >
          <option value="">Tất cả loại đơn</option>
          {ORDER_TYPE_VALUES.map((value) => (
            <option key={value} value={value}>
              {LISTING_ORDER_TYPE_LABELS[value]}
            </option>
          ))}
        </Select>
      </FilterBar>

      {query.isError ? (
        <ErrorState
          title="Không thể tải danh sách đơn đăng tin"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(order) => order.id}
            loading={query.isPending}
            skeletonRows={8}
            onRowClick={(order) => toggleExpanded(order.id)}
            isRowExpanded={(order) => expandedIds.has(order.id)}
            renderExpandedRow={renderExpandedRow}
            ariaLabel="Danh sách đơn đăng tin"
            empty={
              <EmptyState
                icon={<FileText className="size-5" strokeWidth={1.8} />}
                title="Chưa có đơn nào"
                description={
                  hasActiveFilters
                    ? "Không có đơn nào khớp với bộ lọc hiện tại."
                    : "Đơn mua gói, gia hạn và đẩy tin sẽ xuất hiện ở đây."
                }
                action={
                  hasActiveFilters ? (
                    <Button variant="outline" size="sm" onClick={clearFilters}>
                      Xoá bộ lọc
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
              itemLabel="đơn"
            />
          ) : null}
        </>
      )}
    </div>
  );
}
