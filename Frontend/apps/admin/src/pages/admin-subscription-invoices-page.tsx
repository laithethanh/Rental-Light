import { formatMoney, formatPercent } from "@repo/formatters";
import {
  PERMISSION_CODES,
  type AdminSubscriptionInvoice,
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
  Info,
  ReceiptText,
} from "lucide-react";
import {
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useSearchParams } from "react-router-dom";
import { EntitySearchSelect } from "../components/entity-search-select";
import { SubscriptionInvoiceKindBadge } from "../components/subscription-invoice-kind-badge";
import { EntityLink } from "../components/subscriptions/entity-link";
import { PeriodRange } from "../components/subscriptions/period-range";
import {
  getAdminHouseOption,
  getAdminLandlordOption,
  searchAdminHouses,
  searchAdminLandlords,
} from "../lib/entity-picker";
import { adminKeys } from "../lib/query-keys";
import { subscriptionApi } from "../lib/subscription-api";

const PAGE_SIZE = 20;

type InvoiceStatus = AdminSubscriptionInvoice["status"];
type InvoiceTab = "all" | InvoiceStatus;

const INVOICE_STATUS_VALUES: readonly InvoiceStatus[] = [
  "pending",
  "paid",
  "overdue",
  "canceled",
];

const STATUS_TABS: ReadonlyArray<{ value: InvoiceTab; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "pending", label: "Chờ thanh toán" },
  { value: "paid", label: "Đã trả" },
  { value: "overdue", label: "Quá hạn" },
  { value: "canceled", label: "Đã hủy" },
];

const EMPTY_COPY: Record<InvoiceTab, { title: string; description: string }> = {
  all: {
    title: "Chưa có hóa đơn phí quản lý",
    description: "Hóa đơn định kỳ và điều chỉnh sẽ xuất hiện ở đây.",
  },
  pending: {
    title: "Không có hóa đơn chờ thanh toán",
    description: "Không có hóa đơn nào đang chờ chủ trọ thanh toán.",
  },
  paid: {
    title: "Không có hóa đơn đã trả",
    description: "Chưa có hóa đơn nào được thanh toán.",
  },
  overdue: {
    title: "Không có hóa đơn quá hạn",
    description: "Không có hóa đơn nào quá hạn thanh toán.",
  },
  canceled: {
    title: "Không có hóa đơn đã hủy",
    description: "Chưa có hóa đơn nào bị hủy.",
  },
};

const HOUSE_ID_PATTERN = /^[1-9]\d*$/;

const parseStatus = (value: string | null): InvoiceTab =>
  value !== null && (INVOICE_STATUS_VALUES as readonly string[]).includes(value)
    ? (value as InvoiceStatus)
    : "all";

const parsePage = (value: string | null): number => {
  if (value === null) return 1;

  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
};

const parsePositiveInt = (value: string | null): number | undefined => {
  if (value === null || !HOUSE_ID_PATTERN.test(value)) return undefined;

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) ? parsed : undefined;
};

const stopRowActivationOnKey = (
  event: ReactKeyboardEvent<HTMLElement>,
) => {
  if (event.key === "Enter" || event.key === " ") {
    event.stopPropagation();
  }
};

export function AdminSubscriptionInvoicesPage() {
  const permissions = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<number>>(
    () => new Set(),
  );

  const status = parseStatus(searchParams.get("status"));
  const houseId = parsePositiveInt(searchParams.get("houseId"));
  const landlordId = parsePositiveInt(searchParams.get("landlordId"));
  const page = parsePage(searchParams.get("page"));
  const q = searchParams.get("q") ?? "";
  const searchTerm = q.trim();

  const canReviewHouses = permissions.has(PERMISSION_CODES.HOUSE_REVIEW);
  const canViewUsers = permissions.has(PERMISSION_CODES.ACCOUNTS_VIEW);

  const writeParams = (next: {
    status: InvoiceTab;
    houseId: number | undefined;
    landlordId: number | undefined;
    q: string;
    page: number;
  }) => {
    const params = new URLSearchParams();
    const nextQ = next.q.trim();

    if (next.status !== "all") params.set("status", next.status);
    if (next.houseId !== undefined) {
      params.set("houseId", String(next.houseId));
    }
    if (next.landlordId !== undefined) {
      params.set("landlordId", String(next.landlordId));
    }
    if (nextQ !== "") params.set("q", nextQ);
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const queryParams = {
    page,
    limit: PAGE_SIZE,
    status: status === "all" ? undefined : status,
    houseId,
    landlordId,
    q: searchTerm === "" ? undefined : searchTerm,
  };

  const query = useQuery({
    queryKey: adminKeys.subscriptionInvoices(queryParams),
    queryFn: () => subscriptionApi.listAdminInvoices(queryParams),
    placeholderData: keepPreviousData,
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;
  const hasIdFilters = houseId !== undefined || landlordId !== undefined;
  const hasActiveFilters =
    status !== "all" || hasIdFilters || searchTerm !== "";

  const clearFilters = () => {
    writeParams({
      status: "all",
      houseId: undefined,
      landlordId: undefined,
      q: "",
      page: 1,
    });
  };

  const handleSearchChange = (value: string) => {
    if (value.trim() === searchTerm) return;

    writeParams({ status, houseId, landlordId, q: value, page: 1 });
  };

  const handleHouseFilterChange = (nextHouseId: number | undefined) => {
    if (nextHouseId === houseId) return;

    writeParams({
      status,
      houseId: nextHouseId,
      landlordId,
      q: searchTerm,
      page: 1,
    });
  };

  const handleLandlordFilterChange = (nextLandlordId: number | undefined) => {
    if (nextLandlordId === landlordId) return;

    writeParams({
      status,
      houseId,
      landlordId: nextLandlordId,
      q: searchTerm,
      page: 1,
    });
  };

  const houseFilterName =
    houseId === undefined
      ? undefined
      : items.find((invoice) => invoice.house.id === houseId)?.house.name;
  const landlordFilterName =
    landlordId === undefined
      ? undefined
      : items.find((invoice) => invoice.landlord.id === landlordId)?.landlord
          .fullName;

  const handleStatusChange = (value: string) => {
    const nextStatus = parseStatus(value);
    if (nextStatus === status) return;

    writeParams({
      status: nextStatus,
      houseId,
      landlordId,
      q: searchTerm,
      page: 1,
    });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({
      status,
      houseId,
      landlordId,
      q: searchTerm,
      page: Math.max(1, nextPage),
    });
  };

  const toggleExpanded = (invoiceId: number) => {
    setExpandedIds((current) => {
      const next = new Set(current);

      if (next.has(invoiceId)) {
        next.delete(invoiceId);
      } else {
        next.add(invoiceId);
      }

      return next;
    });
  };

  const columns: DataTableColumn<AdminSubscriptionInvoice>[] = [
    {
      key: "expand",
      header: <span className="sr-only">Chi tiết</span>,
      width: "44px",
      cell: (invoice) => {
        const expanded = expandedIds.has(invoice.id);

        return (
          <IconButton
            size="sm"
            variant="ghost"
            label={
              expanded
                ? `Thu gọn hóa đơn #${invoice.id}`
                : `Xem chi tiết hóa đơn #${invoice.id}`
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
              toggleExpanded(invoice.id);
            }}
            onKeyDown={stopRowActivationOnKey}
          />
        );
      },
    },
    {
      key: "house",
      header: "Nhà / Hóa đơn",
      width: "196px",
      cell: (invoice) => (
        <div className="min-w-0 max-w-[220px]">
          <p
            title={invoice.house.name}
            className="truncate font-medium text-foreground"
          >
            {invoice.house.name}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted-foreground">
            <EntityLink
              to={`/houses/${invoice.house.id}`}
              enabled={canReviewHouses}
              ariaLabel={`Xem nhà #${invoice.house.id}`}
              stopRowActivation
            >
              #{invoice.house.id}
            </EntityLink>
            <span aria-hidden>·</span>
            <span className="font-mono">HĐ #{invoice.id}</span>
          </p>
        </div>
      ),
    },
    {
      key: "landlord",
      header: "Chủ trọ",
      width: "188px",
      cell: (invoice) => (
        <div className="min-w-0 max-w-[220px]">
          <p
            title={invoice.landlord.fullName}
            className="truncate font-medium text-foreground"
          >
            {invoice.landlord.fullName}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-muted-foreground">
            <EntityLink
              to={`/users/${invoice.landlord.id}`}
              enabled={canViewUsers}
              ariaLabel={`Xem chủ trọ #${invoice.landlord.id}`}
              stopRowActivation
            >
              #{invoice.landlord.id}
            </EntityLink>
            {invoice.landlord.phone !== null ? (
              <>
                <span aria-hidden>·</span>
                <span className="font-mono text-[11px] whitespace-nowrap">
                  {invoice.landlord.phone}
                </span>
              </>
            ) : null}
          </p>
        </div>
      ),
    },
    {
      key: "kind",
      header: "Loại",
      width: "88px",
      cell: (invoice) => (
        <SubscriptionInvoiceKindBadge kind={invoice.kind} />
      ),
    },
    {
      key: "period",
      header: "Kỳ",
      width: "164px",
      cell: (invoice) => (
        <PeriodRange
          start={invoice.periodStart}
          end={invoice.periodEnd}
        />
      ),
    },
    {
      key: "totalAmount",
      header: "T.Tiền",
      align: "right",
      width: "156px",
      cell: (invoice) => (
        <div className="flex flex-col items-end gap-0.5">
          <MoneyText value={invoice.totalAmount} />
          <span className="text-[11px] leading-tight whitespace-nowrap text-muted-foreground tabular-nums">
            {formatMoney(invoice.amount)} + VAT{" "}
            {formatMoney(invoice.vatAmount)}
          </span>
        </div>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      width: "136px",
      cell: (invoice) => (
        <StatusBadge
          domain="subscription_invoice"
          status={invoice.status}
        />
      ),
    },
    {
      key: "dueDate",
      header: "Hạn / Đã trả",
      width: "116px",
      cell: (invoice) => (
        <div className="flex flex-col gap-0.5">
          <DateTimeText
            value={invoice.dueDate}
            mode="date"
            className="text-xs text-foreground"
          />
          {invoice.paidAt === null ? (
            <span className="text-[11px] text-muted-foreground">
              Chưa thanh toán
            </span>
          ) : (
            <span className="text-[11px] whitespace-nowrap text-muted-foreground">
              Trả <DateTimeText value={invoice.paidAt} mode="date" />
            </span>
          )}
        </div>
      ),
    },
  ];

  const renderExpandedRow = (invoice: AdminSubscriptionInvoice) => {
    const detailItems: KeyValueItem[] = [
      {
        label: "Số phòng",
        value: String(invoice.roomCount),
      },
      {
        label: "Giá/phòng",
        value: <MoneyText value={invoice.pricePerRoom} />,
      },
      {
        label: "Tạm tính",
        value: <MoneyText value={invoice.amount} />,
      },
      {
        label: "VAT",
        value: formatPercent(invoice.vatPercent),
      },
      {
        label: "Tiền VAT",
        value: <MoneyText value={invoice.vatAmount} />,
      },
      {
        label: "Tổng thanh toán",
        value: <MoneyText value={invoice.totalAmount} />,
      },
      {
        label: "Tạo lúc",
        value: <DateTimeText value={invoice.createdAt} />,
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

  const emptyCopy = EMPTY_COPY[status];

  return (
    <div>
      <PageHeader
        title="Hóa đơn phí quản lý"
        description="Hóa đơn định kỳ và điều chỉnh phí quản lý."
      />

      <FilterBar
        className="mb-4"
        onReset={hasActiveFilters ? clearFilters : undefined}
        resetLabel="Xoá bộ lọc"
      >
        <Tabs
          variant="underline"
          ariaLabel="Lọc hóa đơn phí quản lý theo trạng thái"
          items={tabs}
          value={status}
          onValueChange={handleStatusChange}
        />
        <EntitySearchSelect
          id="invoice-filter-house-id"
          label="Lọc theo nhà"
          placeholder="Chọn nhà"
          searchPlaceholder="Tìm theo tên hoặc địa chỉ nhà…"
          clearLabel="Tất cả nhà"
          value={houseId}
          className="sm:w-48"
          onChange={handleHouseFilterChange}
          queryKey={(search) =>
            adminKeys.houses({ picker: true, page: 1, limit: 20, search })
          }
          loadOptions={searchAdminHouses}
          resolveSelected={getAdminHouseOption}
        />
        <EntitySearchSelect
          id="invoice-filter-landlord-id"
          label="Lọc theo chủ trọ"
          placeholder="Chọn chủ trọ"
          searchPlaceholder="Tìm theo tên, SĐT hoặc email…"
          clearLabel="Tất cả chủ trọ"
          value={landlordId}
          className="sm:w-48"
          onChange={handleLandlordFilterChange}
          queryKey={(search) =>
            adminKeys.landlordApplications({
              picker: true,
              page: 1,
              limit: 20,
              search,
            })
          }
          loadOptions={searchAdminLandlords}
          resolveSelected={getAdminLandlordOption}
        />
        <SearchInput
          value={q}
          onChange={handleSearchChange}
          placeholder="Tên nhà, chủ trọ, SĐT hoặc email…"
          ariaLabel="Tìm hóa đơn theo tên nhà, chủ trọ, số điện thoại hoặc email"
          debounceMs={300}
          className="sm:ml-auto"
        />
      </FilterBar>

      {hasIdFilters ? (
        <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Đang lọc theo:</span>
          {houseId !== undefined ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                writeParams({
                  status,
                  houseId: undefined,
                  landlordId,
                  q: searchTerm,
                  page: 1,
                })
              }
            >
              {houseFilterName ?? "Nhà"} #{houseId} · Bỏ lọc
            </Button>
          ) : null}
          {landlordId !== undefined ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                writeParams({
                  status,
                  houseId,
                  landlordId: undefined,
                  q: searchTerm,
                  page: 1,
                })
              }
            >
              {landlordFilterName ?? "Chủ trọ"} #{landlordId} · Bỏ lọc
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mb-4 flex items-start gap-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
        <Info
          className="mt-0.5 size-3.5 shrink-0 text-primary"
          strokeWidth={1.9}
          aria-hidden
        />
        <p>
          Chủ trọ thanh toán qua cổng VNPay. Admin chỉ theo dõi trạng thái hóa
          đơn tại đây.
        </p>
      </div>

      {query.isError ? (
        <ErrorState
          title="Không thể tải danh sách hóa đơn phí quản lý"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(invoice) => invoice.id}
            loading={query.isPending}
            skeletonRows={8}
            onRowClick={(invoice) => toggleExpanded(invoice.id)}
            isRowExpanded={(invoice) => expandedIds.has(invoice.id)}
            renderExpandedRow={renderExpandedRow}
            ariaLabel="Danh sách hóa đơn phí quản lý"
            empty={
              <EmptyState
                icon={<ReceiptText className="size-5" strokeWidth={1.8} />}
                title={emptyCopy.title}
                description={
                  hasActiveFilters
                    ? "Không có hóa đơn nào khớp với bộ lọc hiện tại."
                    : emptyCopy.description
                }
                action={
                  hasActiveFilters ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={clearFilters}
                    >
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
              itemLabel="hóa đơn"
            />
          ) : null}
        </>
      )}
    </div>
  );
}
