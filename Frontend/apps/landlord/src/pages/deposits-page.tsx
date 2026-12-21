import type { DepositStatus } from "@repo/types";
import { Button, EmptyState } from "@repo/ui";
import { HandCoins, Plus, RefreshCw, SearchX, TimerReset } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CreateHouseDepositDialog } from "../components/deposits/create-house-deposit-dialog";
import { DepositCard } from "../components/deposits/deposit-card";
import { DepositDetailDrawer } from "../components/deposits/deposit-detail-drawer";
import { PageHeader } from "../components/ui/page-header";
import { StatusTabs } from "../components/ui/status-tabs";
import { ErrorBlock, LoadingBlock, PageSkeleton } from "../components/ui/states";
import { useDepositActions, useHouseDepositCounts, useHouseDeposits } from "../hooks/use-deposits";
import { usePermissions } from "@repo/ui/vite";
import { useHouseContext } from "../lib/house-context";
import { PERMISSION_CODES } from "@repo/types";
import { secondsUntil } from "@repo/formatters";

const DEPOSIT_TABS = [
  { value: "pending", label: "Chờ thanh toán" },
  { value: "expiring", label: "Sắp hết hạn" },
  { value: "held", label: "Đang giữ cọc" },
  { value: "converted", label: "Đã vào hợp đồng" },
  { value: "refunded", label: "Đã hoàn cọc" },
  { value: "forfeited", label: "Đã tịch thu" },
  { value: "expired", label: "Hết hạn" },
  { value: "canceled", label: "Đã hủy" },
  { value: "all", label: "Tất cả" },
] as const;

const DEPOSIT_STATUSES: readonly string[] = DEPOSIT_TABS.map((tab) => tab.value);

const resolveStatus = (value: string | null): string =>
  value !== null && DEPOSIT_STATUSES.includes(value) ? value : "all";

const EXPIRING_WINDOW_SECONDS = 86_400;

const EMPTY_COPY: Record<string, { title: string; description: string }> = {
  pending: {
    title: "Không có cọc nào chờ thanh toán",
    description: "Cọc mới khách tạo sẽ xuất hiện ở đây kèm thời hạn giữ chỗ.",
  },
  expiring: {
    title: "Không có cọc nào sắp hết hạn",
    description: "Các cọc chờ thanh toán trong 24 giờ tới sẽ được nhắc tại đây.",
  },
  held: {
    title: "Chưa có cọc nào đang giữ",
    description: "Cọc đã thanh toán thành công sẽ chuyển sang trạng thái đang giữ.",
  },
  converted: {
    title: "Chưa có cọc nào chuyển vào hợp đồng",
    description: "Cọc được dùng cho hợp đồng thuê sẽ được ghi nhận tại đây.",
  },
  refunded: {
    title: "Chưa có cọc nào được hoàn",
    description: "Các lệnh hoàn thành công sẽ được tổng hợp tại đây.",
  },
  forfeited: {
    title: "Chưa có cọc nào bị tịch thu",
    description: "Cọc bị tịch thu một phần hoặc toàn bộ sẽ được lưu tại đây.",
  },
  expired: {
    title: "Không có cọc hết hạn",
    description: "Cọc quá hạn thanh toán sẽ tự động chuyển sang trạng thái hết hạn.",
  },
  canceled: {
    title: "Không có cọc bị hủy",
    description: "Cọc bị hủy bởi khách hoặc chủ trọ sẽ được lưu để tra cứu.",
  },
  all: {
    title: "Chưa có tiền cọc nào",
    description: "Khi khách đặt cọc giữ phòng, khoản cọc sẽ xuất hiện tại đây.",
  },
};

export function DepositsPage() {
  const params = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const houseContext = useHouseContext();
  const permissions = usePermissions();

  const routeHouseIdRaw = Number(params.houseId);
  const routeHouseId =
    Number.isInteger(routeHouseIdRaw) && routeHouseIdRaw > 0
      ? routeHouseIdRaw
      : null;
  const houseId = routeHouseId ?? houseContext.selectedHouseId;
  const house =
    houseContext.houses.find((item) => item.id === houseId) ??
    houseContext.selectedHouse;

  const status = resolveStatus(searchParams.get("status"));
  const queryStatus: DepositStatus | undefined =
    status === "all"
      ? undefined
      : status === "expiring"
        ? "pending"
        : (status as DepositStatus);

  const listQuery = useHouseDeposits(houseId, { status: queryStatus });
  const countsQuery = useHouseDepositCounts(houseId);
  const counts = countsQuery.data;
  const depositActions = useDepositActions(houseId);

  const items = useMemo(
    () => listQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [listQuery.data],
  );
  const visibleItems = useMemo(() => {
    if (status !== "expiring") return items;
    return items.filter((deposit) => {
      const remaining = secondsUntil(deposit.expiredAt);
      return remaining > 0 && remaining <= EXPIRING_WINDOW_SECONDS;
    });
  }, [items, status]);

  const [selection, setSelection] = useState<{
    houseId: number | null;
    id: number | null;
  }>({ houseId: null, id: null });
  const [createOpen, setCreateOpen] = useState(false);
  const selectedId = selection.houseId === houseId ? selection.id : null;

  const setStatus = (next: string) => {
    const updated = new URLSearchParams(searchParams);
    if (next === "all") updated.delete("status");
    else updated.set("status", next);
    setSearchParams(updated, { replace: true });
  };

  if (permissions.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  if (!permissions.has(PERMISSION_CODES.DEPOSIT_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Tiền cọc" />
        <EmptyState
          icon={<SearchX className="size-5" strokeWidth={1.8} />}
          title="Bạn không có quyền xem tiền cọc"
          description="Liên hệ chủ tài khoản để được cấp quyền quản lý tiền cọc."
        />
      </div>
    );
  }

  if (houseContext.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  const canManage = permissions.has(PERMISSION_CODES.DEPOSIT_MANAGE);
  const canCancelDeposit =
    canManage || permissions.has(PERMISSION_CODES.DEPOSIT_CREATE);
  const canRecordCash = permissions.has(PERMISSION_CODES.PAYMENT_CONFIRM);
  const canCreateDeposit =
    canManage &&
    houseId !== null &&
    house !== null &&
    house !== undefined &&
    house.id === houseId &&
    house.allowDirectPayment;
  const emptyCopy = EMPTY_COPY[status] ?? EMPTY_COPY.all;
  const pageTitle = "Tiền cọc";
  const showLoadMore =
    listQuery.hasNextPage && visibleItems.length === 0 && status === "expiring";

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={
          routeHouseId !== null && houseId !== null
            ? [
                { label: "Nhà trọ", to: "/houses" },
                { label: house?.name ?? "Nhà trọ", to: `/houses/${houseId}` },
                { label: pageTitle },
              ]
            : undefined
        }
        title={pageTitle}
        description={
          house !== null && house !== undefined
            ? `Theo dõi cọc giữ phòng, hoàn cọc và tịch thu tại ${house.name}.`
            : "Theo dõi cọc giữ phòng, hạn thanh toán, hoàn cọc và tịch thu."
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canCreateDeposit ? (
              <Button
                size="md"
                leftIcon={<Plus className="size-4" strokeWidth={2.1} />}
                onClick={() => setCreateOpen(true)}
              >
                Tạo cọc
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="md"
              loading={listQuery.isFetching && !listQuery.isFetchingNextPage}
              leftIcon={<RefreshCw className="size-4" strokeWidth={1.9} />}
              onClick={() => {
                void listQuery.refetch();
                void countsQuery.refetch();
              }}
            >
              Làm mới
            </Button>
          </div>
        }
      />

      {houseContext.isError ? (
        <ErrorBlock
          error={houseContext.error}
          onRetry={houseContext.refetch}
          retrying={houseContext.isFetching}
          title="Không thể tải danh sách nhà"
        />
      ) : houseId === null ? (
        <EmptyState
          icon={<HandCoins className="size-5" strokeWidth={1.8} />}
          title={
            houseContext.houses.length === 0
              ? "Chưa có nhà trọ nào"
              : "Chọn nhà trọ để xem tiền cọc"
          }
          description={
            houseContext.houses.length === 0
              ? "Tạo nhà trọ đầu tiên để bắt đầu quản lý cọc giữ phòng."
              : "Dùng bộ chọn nhà trọ ở thanh trên cùng để xem cọc của từng nhà."
          }
          action={
            houseContext.houses.length === 0 ? (
              <Link
                to="/houses"
                className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors outline-none hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                Tạo nhà trọ
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="surface-panel p-3 sm:p-4">
            <StatusTabs
              tabs={DEPOSIT_TABS.map((tab) => {
                const count = counts?.[tab.value];
                return count !== undefined && count > 0
                  ? { ...tab, count }
                  : tab;
              })}
              value={status}
              onValueChange={setStatus}
              ariaLabel="Lọc tiền cọc theo trạng thái"
            />
            {status === "expiring" ? (
              <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-status-yellow-bg/40 px-2.5 py-2 text-xs leading-relaxed text-status-yellow-fg">
                <TimerReset className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.9} aria-hidden />
                Chỉ hiện cọc chờ thanh toán còn dưới 24 giờ. Nhấn “Tải thêm” nếu chưa
                thấy cọc cần nhắc.
              </p>
            ) : null}
          </div>

          {listQuery.isLoading ? (
            <LoadingBlock label="Đang tải tiền cọc..." variant="list" rows={5} />
          ) : listQuery.isError ? (
            <ErrorBlock
              error={listQuery.error}
              onRetry={() => void listQuery.refetch()}
              retrying={listQuery.isFetching}
              title="Không thể tải tiền cọc"
            />
          ) : visibleItems.length === 0 ? (
            <EmptyState
              icon={
                status === "expiring" ? (
                  <TimerReset className="size-5" strokeWidth={1.8} />
                ) : (
                  <HandCoins className="size-5" strokeWidth={1.8} />
                )
              }
              title={emptyCopy.title}
              description={emptyCopy.description}
              action={
                showLoadMore || status !== "all" ? (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {showLoadMore ? (
                      <Button
                        variant="outline"
                        size="md"
                        loading={listQuery.isFetchingNextPage}
                        onClick={() => void listQuery.fetchNextPage()}
                      >
                        Tải thêm cọc
                      </Button>
                    ) : null}
                    {status !== "all" ? (
                      <Button variant="outline" size="md" onClick={() => setStatus("all")}>
                        Xem tất cả tiền cọc
                      </Button>
                    ) : null}
                  </div>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Đã tải {visibleItems.length} cọc
                  {status === "expiring" && visibleItems.length !== items.length
                    ? ` trong ${items.length} cọc chờ`
                    : ""}
                  {listQuery.hasNextPage ? " · còn cọc khác" : ""}
                </p>
              </div>

              <ul className="space-y-2">
                {visibleItems.map((deposit) => (
                  <DepositCard
                    key={deposit.id}
                    deposit={deposit}
                    canManage={canManage}
                    onOpen={() =>
                      setSelection({ houseId, id: deposit.id })
                    }
                  />
                ))}
              </ul>

              {listQuery.hasNextPage ? (
                <div className="flex justify-center pt-1">
                  <Button
                    variant="outline"
                    size="md"
                    loading={listQuery.isFetchingNextPage}
                    onClick={() => void listQuery.fetchNextPage()}
                  >
                    Tải thêm cọc
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </>
      )}

      <DepositDetailDrawer
        open={selectedId !== null}
        onOpenChange={(next) => {
          if (!next) setSelection({ houseId, id: null });
        }}
        depositId={selectedId}
        houseId={houseId ?? 0}
        canManage={canManage}
        canCancel={canCancelDeposit}
        canRecordCash={canRecordCash}
      />

      <CreateHouseDepositDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        houseId={houseId ?? 0}
        houseName={house?.name ?? "nhà trọ"}
        onSubmit={async (input) => {
          if (houseId === null) return;
          const deposit = await depositActions.create.mutateAsync(input);
          setSelection({ houseId, id: deposit.id });
        }}
      />
    </div>
  );
}
