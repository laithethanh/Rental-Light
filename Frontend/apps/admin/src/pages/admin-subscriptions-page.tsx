import { PERMISSION_CODES, type LandlordSubscription } from "@repo/types";
import {
  Button,
  DataTable,
  DateTimeText,
  EmptyState,
  ErrorState,
  MoneyText,
  PageHeader,
  Pagination,
  StatusBadge,
  Tabs,
  type DataTableColumn,
  type TabItem,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ChevronRight, RefreshCw, Wallet } from "lucide-react";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { EntityLink } from "../components/subscriptions/entity-link";
import { PeriodRange } from "../components/subscriptions/period-range";
import { SubscriptionDetailSheet } from "../components/subscriptions/subscription-detail-sheet";
import { SyncSubscriptionsDialog } from "../components/subscriptions/sync-subscriptions-dialog";
import { adminKeys } from "../lib/query-keys";
import { subscriptionApi } from "../lib/subscription-api";

const PAGE_SIZE = 20;

type SubscriptionStatus = LandlordSubscription["status"];
type SubscriptionTab = "all" | SubscriptionStatus;

const SUBSCRIPTION_STATUS_VALUES: readonly SubscriptionStatus[] = [
  "active",
  "warning",
  "locked",
  "canceled",
];

const STATUS_TABS: ReadonlyArray<{ value: SubscriptionTab; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "active", label: "Đang hiệu lực" },
  { value: "warning", label: "Sắp quá hạn" },
  { value: "locked", label: "Đã khoá" },
  { value: "canceled", label: "Đã huỷ" },
];

const EMPTY_COPY: Record<SubscriptionTab, { title: string; description: string }> = {
  all: {
    title: "Chưa có phí quản lý nào",
    description: "Phí quản lý sẽ xuất hiện khi nhà được cấu hình tính phí.",
  },
  active: {
    title: "Không có nhà đang hiệu lực",
    description: "Chưa có nhà nào đang ở trạng thái hiệu lực phí quản lý.",
  },
  warning: {
    title: "Không có nhà sắp quá hạn",
    description: "Không có nhà nào sắp đến hạn thanh toán phí quản lý.",
  },
  locked: {
    title: "Không có nhà bị khoá",
    description: "Không có nhà nào đang bị khoá do phí quản lý.",
  },
  canceled: {
    title: "Không có phí quản lý đã huỷ",
    description: "Chưa có phí quản lý nào bị huỷ.",
  },
};

const parseStatusTab = (value: string | null): SubscriptionTab =>
  value !== null &&
  (SUBSCRIPTION_STATUS_VALUES as readonly string[]).includes(value)
    ? (value as SubscriptionStatus)
    : "all";

const parsePage = (value: string | null): number => {
  if (value === null) return 1;

  const parsed = Number.parseInt(value, 10);

  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
};

export function AdminSubscriptionsPage() {
  const permissions = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedSubscription, setSelectedSubscription] =
    useState<LandlordSubscription | null>(null);
  const [syncOpen, setSyncOpen] = useState(false);

  const status = parseStatusTab(searchParams.get("status"));
  const page = parsePage(searchParams.get("page"));

  const canManage = permissions.has(PERMISSION_CODES.SUBSCRIPTION_MANAGE);
  const canReviewHouses = permissions.has(PERMISSION_CODES.HOUSE_REVIEW);
  const canViewUsers = permissions.has(PERMISSION_CODES.ACCOUNTS_VIEW);

  const writeParams = (next: { status: SubscriptionTab; page: number }) => {
    const params = new URLSearchParams();

    if (next.status !== "all") params.set("status", next.status);
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const queryParams = {
    page,
    limit: PAGE_SIZE,
    status: status === "all" ? undefined : status,
  };

  const query = useQuery({
    queryKey: adminKeys.subscriptions(queryParams),
    queryFn: () => subscriptionApi.listAdmin(queryParams),
    placeholderData: keepPreviousData,
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const handleStatusChange = (value: string) => {
    const nextStatus = parseStatusTab(value);
    if (nextStatus === status) return;

    writeParams({ status: nextStatus, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({ status, page: Math.max(1, nextPage) });
  };

  const columns: DataTableColumn<LandlordSubscription>[] = [
    {
      key: "houseId",
      header: "Nhà",
      width: "92px",
      cell: (subscription) => (
        <EntityLink
          to={`/houses/${subscription.houseId}`}
          enabled={canReviewHouses}
          ariaLabel={`Xem nhà #${subscription.houseId}`}
          stopRowActivation
        >
          #{subscription.houseId}
        </EntityLink>
      ),
    },
    {
      key: "landlordId",
      header: "Chủ trọ",
      width: "112px",
      cell: (subscription) => (
        <EntityLink
          to={`/users/${subscription.landlordId}`}
          enabled={canViewUsers}
          ariaLabel={`Xem chủ trọ #${subscription.landlordId}`}
          stopRowActivation
        >
          #{subscription.landlordId}
        </EntityLink>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      width: "152px",
      cell: (subscription) => (
        <StatusBadge domain="subscription" status={subscription.status} />
      ),
    },
    {
      key: "pricePerRoom",
      header: "Giá/phòng",
      align: "right",
      width: "124px",
      cell: (subscription) => (
        <MoneyText value={subscription.pricePerRoom} />
      ),
    },
    {
      key: "roomCount",
      header: "Phòng",
      align: "right",
      width: "76px",
      cell: (subscription) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {subscription.roomCount}
        </span>
      ),
    },
    {
      key: "monthlyAmount",
      header: "/tháng",
      align: "right",
      width: "132px",
      cell: (subscription) => (
        <MoneyText
          value={subscription.monthlyAmount}
          className="font-semibold text-foreground"
        />
      ),
    },
    {
      key: "currentPeriod",
      header: "Kỳ hiện tại",
      width: "196px",
      cell: (subscription) => (
        <PeriodRange
          start={subscription.currentPeriodStart}
          end={subscription.currentPeriodEnd}
        />
      ),
    },
    {
      key: "nextDueDate",
      header: "Hạn kế tiếp",
      width: "120px",
      cell: (subscription) => (
        <DateTimeText
          value={subscription.nextDueDate}
          mode="date"
          className="text-xs text-muted-foreground"
        />
      ),
    },
    {
      key: "open",
      header: <span className="sr-only">Chi tiết</span>,
      align: "right",
      width: "44px",
      hideBelow: "md",
      cell: () => (
        <ChevronRight
          className="ml-auto size-4 text-muted-foreground"
          strokeWidth={1.9}
          aria-hidden
        />
      ),
    },
  ];

  const tabs: TabItem[] = STATUS_TABS.map((tab) => ({
    value: tab.value,
    label: tab.label,
  }));

  const emptyCopy = EMPTY_COPY[status];

  return (
    <div>
      <PageHeader
        title="Phí quản lý"
        description="Tình trạng phí quản lý theo từng nhà."
        actions={
          canManage ? (
            <Button
              variant="primary"
              size="md"
              leftIcon={<RefreshCw aria-hidden />}
              onClick={() => setSyncOpen(true)}
            >
              Đồng bộ kỳ phí
            </Button>
          ) : undefined
        }
      />

      <Tabs
        variant="underline"
        ariaLabel="Lọc phí quản lý theo trạng thái"
        items={tabs}
        value={status}
        onValueChange={handleStatusChange}
        className="mb-4"
      />

      {query.isError ? (
        <ErrorState
          title="Không thể tải danh sách phí quản lý"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(subscription) => subscription.id}
            loading={query.isPending}
            skeletonRows={8}
            onRowClick={(subscription) => setSelectedSubscription(subscription)}
            ariaLabel="Danh sách phí quản lý"
            empty={
              <EmptyState
                icon={<Wallet className="size-5" strokeWidth={1.8} />}
                title={emptyCopy.title}
                description={emptyCopy.description}
                action={
                  status !== "all" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => writeParams({ status: "all", page: 1 })}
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
              itemLabel="nhà"
            />
          ) : null}
        </>
      )}

      {selectedSubscription !== null ? (
        <SubscriptionDetailSheet
          subscriptionId={selectedSubscription.id}
          preview={selectedSubscription}
          canReviewHouses={canReviewHouses}
          canViewUsers={canViewUsers}
          onClose={() => setSelectedSubscription(null)}
        />
      ) : null}

      {canManage && syncOpen ? (
        <SyncSubscriptionsDialog open onOpenChange={setSyncOpen} />
      ) : null}
    </div>
  );
}
