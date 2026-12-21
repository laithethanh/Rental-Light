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
  StatusBadge,
  Tabs,
  TextField,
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
import { SubscriptionInvoiceKindBadge } from "../components/subscription-invoice-kind-badge";
import { EntityLink } from "../components/subscriptions/entity-link";
import { PeriodRange } from "../components/subscriptions/period-range";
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
  { value: "pending", label: "Chờ trả" },
  { value: "paid", label: "Đã trả" },
  { value: "overdue", label: "Quá hạn" },
  { value: "canceled", label: "Đã huỷ" },
];

const EMPTY_COPY: Record<InvoiceTab, { title: string; description: string }> = {
  all: {
    title: "Chưa có hoá đơn phí quản lý",
    description: "Hoá đơn định kỳ và điều chỉnh sẽ xuất hiện ở đây.",
  },
  pending: {
    title: "Không có hoá đơn chờ trả",
    description: "Không có hoá đơn nào đang chờ chủ trọ thanh toán.",
  },
  paid: {
    title: "Không có hoá đơn đã trả",
    description: "Chưa có hoá đơn nào được thanh toán.",
  },
  overdue: {
    title: "Không có hoá đơn quá hạn",
    description: "Không có hoá đơn nào quá hạn thanh toán.",
  },
  canceled: {
    title: "Không có hoá đơn đã huỷ",
    description: "Chưa có hoá đơn nào bị huỷ.",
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

const parseIdInput = (
  raw: string,
): { value: number | undefined; error: string | null } => {
  const trimmed = raw.trim();

  if (trimmed === "") return { value: undefined, error: null };
  if (!HOUSE_ID_PATTERN.test(trimmed)) {
    return { value: undefined, error: "ID phải là số nguyên dương." };
  }

  const parsed = Number(trimmed);

  return Number.isSafeInteger(parsed)
    ? { value: parsed, error: null }
    : { value: undefined, error: "ID phải là số nguyên dương." };
};

const stopRowActivationOnKey = (
  event: ReactKeyboardEvent<HTMLElement>,
) => {
  if (event.key === "Enter" || event.key === " ") {
    event.stopPropagation();
  }
};

interface InvoiceIdFilterInputProps {
  id: string;
  label: string;
  placeholder: string;
  value: number | undefined;
  onCommit: (value: number | undefined) => void;
}

function InvoiceIdFilterInput({
  id,
  label,
  placeholder,
  value,
  onCommit,
}: InvoiceIdFilterInputProps) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  const [error, setError] = useState<string | null>(null);

  const commit = () => {
    const parsed = parseIdInput(draft);

    if (parsed.error !== null) {
      setError(parsed.error);
      return;
    }

    setError(null);
    onCommit(parsed.value);
  };

  return (
    <div className="w-full sm:w-44">
      <TextField
        id={id}
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        error={error ?? undefined}
        onChange={(event) => {
          setDraft(event.target.value);
          if (error !== null) setError(null);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className="h-9 w-full text-sm"
      />
      {error !== null ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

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

  const canReviewHouses = permissions.has(PERMISSION_CODES.HOUSE_REVIEW);
  const canViewUsers = permissions.has(PERMISSION_CODES.ACCOUNTS_VIEW);

  const writeParams = (next: {
    status: InvoiceTab;
    houseId: number | undefined;
    landlordId: number | undefined;
    page: number;
  }) => {
    const params = new URLSearchParams();

    if (next.status !== "all") params.set("status", next.status);
    if (next.houseId !== undefined) {
      params.set("houseId", String(next.houseId));
    }
    if (next.landlordId !== undefined) {
      params.set("landlordId", String(next.landlordId));
    }
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const queryParams = {
    page,
    limit: PAGE_SIZE,
    status: status === "all" ? undefined : status,
    houseId,
    landlordId,
  };

  const query = useQuery({
    queryKey: adminKeys.subscriptionInvoices(queryParams),
    queryFn: () => subscriptionApi.listAdminInvoices(queryParams),
    placeholderData: keepPreviousData,
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;
  const hasIdFilters = houseId !== undefined || landlordId !== undefined;
  const hasActiveFilters = status !== "all" || hasIdFilters;

  const clearFilters = () => {
    writeParams({
      status: "all",
      houseId: undefined,
      landlordId: undefined,
      page: 1,
    });
  };

  const handleHouseIdCommit = (nextHouseId: number | undefined) => {
    if (nextHouseId === houseId) return;

    writeParams({
      status,
      houseId: nextHouseId,
      landlordId,
      page: 1,
    });
  };

  const handleLandlordIdCommit = (nextLandlordId: number | undefined) => {
    if (nextLandlordId === landlordId) return;

    writeParams({
      status,
      houseId,
      landlordId: nextLandlordId,
      page: 1,
    });
  };

  const handleStatusChange = (value: string) => {
    const nextStatus = parseStatus(value);
    if (nextStatus === status) return;

    writeParams({ status: nextStatus, houseId, landlordId, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({
      status,
      houseId,
      landlordId,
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
                ? `Thu gọn hoá đơn #${invoice.id}`
                : `Xem chi tiết hoá đơn #${invoice.id}`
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
      key: "id",
      header: "Hoá đơn",
      width: "92px",
      cell: (invoice) => (
        <span className="font-mono text-xs font-medium whitespace-nowrap text-foreground">
          #{invoice.id}
        </span>
      ),
    },
    {
      key: "house",
      header: "Nhà",
      width: "188px",
      cell: (invoice) => (
        <div className="min-w-0 max-w-[210px]">
          <p
            title={invoice.house.name}
            className="truncate font-medium text-foreground"
          >
            {invoice.house.name}
          </p>
          <p className="mt-0.5">
            <EntityLink
              to={`/houses/${invoice.house.id}`}
              enabled={canReviewHouses}
              ariaLabel={`Xem nhà #${invoice.house.id}`}
              stopRowActivation
            >
              #{invoice.house.id}
            </EntityLink>
          </p>
        </div>
      ),
    },
    {
      key: "landlord",
      header: "Chủ trọ",
      width: "200px",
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
      width: "96px",
      cell: (invoice) => (
        <SubscriptionInvoiceKindBadge kind={invoice.kind} />
      ),
    },
    {
      key: "period",
      header: "Kỳ",
      width: "176px",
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
      width: "184px",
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
      width: "148px",
      cell: (invoice) => (
        <StatusBadge
          domain="subscription_invoice"
          status={invoice.status}
        />
      ),
    },
    {
      key: "dueDate",
      header: "Hạn",
      width: "104px",
      cell: (invoice) => (
        <DateTimeText
          value={invoice.dueDate}
          mode="date"
          className="text-xs text-muted-foreground"
        />
      ),
    },
    {
      key: "paidAt",
      header: "Đã trả",
      width: "108px",
      cell: (invoice) =>
        invoice.paidAt === null ? (
          <span className="text-xs text-muted-foreground">—</span>
        ) : (
          <DateTimeText
            value={invoice.paidAt}
            mode="date"
            className="text-xs text-muted-foreground"
          />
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
        title="Hoá đơn phí quản lý"
        description="Hoá đơn định kỳ và điều chỉnh phí quản lý."
      />

      <Tabs
        variant="underline"
        ariaLabel="Lọc hoá đơn phí quản lý theo trạng thái"
        items={tabs}
        value={status}
        onValueChange={handleStatusChange}
        className="mb-3"
      />

      <FilterBar
        className="mb-4"
        onReset={hasActiveFilters ? clearFilters : undefined}
        resetLabel="Xoá bộ lọc"
      >
        <InvoiceIdFilterInput
          key={houseId === undefined ? "house:" : `house:${houseId}`}
          id="invoice-filter-house-id"
          label="Lọc theo ID nhà"
          placeholder="ID nhà"
          value={houseId}
          onCommit={handleHouseIdCommit}
        />
        <InvoiceIdFilterInput
          key={
            landlordId === undefined ? "landlord:" : `landlord:${landlordId}`
          }
          id="invoice-filter-landlord-id"
          label="Lọc theo ID chủ trọ"
          placeholder="Chủ trọ ID"
          value={landlordId}
          onCommit={handleLandlordIdCommit}
        />
      </FilterBar>

      <div className="mb-4 flex items-start gap-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
        <Info
          className="mt-0.5 size-3.5 shrink-0 text-primary"
          strokeWidth={1.9}
          aria-hidden
        />
        <p>
          Chủ trọ thanh toán qua cổng VNPay. Admin chỉ theo dõi trạng thái hoá
          đơn tại đây.
        </p>
      </div>

      {query.isError ? (
        <ErrorState
          title="Không thể tải danh sách hoá đơn phí quản lý"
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
            ariaLabel="Danh sách hoá đơn phí quản lý"
            empty={
              <EmptyState
                icon={<ReceiptText className="size-5" strokeWidth={1.8} />}
                title={emptyCopy.title}
                description={
                  hasIdFilters
                    ? "Không có hoá đơn nào khớp với bộ lọc hiện tại."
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
              itemLabel="hoá đơn"
            />
          ) : null}
        </>
      )}
    </div>
  );
}
