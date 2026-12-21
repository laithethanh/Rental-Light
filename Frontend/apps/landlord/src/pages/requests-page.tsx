import type {
  HouseRentalRequest,
  RentalRequest,
  RentalRequestStatus,
} from "@repo/types";
import { Button, ConfirmDialog, DateField, EmptyState } from "@repo/ui";
import { CalendarRange, Inbox, RefreshCw, SearchX, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { RejectReasonDialog } from "../components/requests/reject-reason-dialog";
import {
  REQUEST_CONFIRM_COPY,
  type RequestConfirmAction,
} from "../components/requests/request-action-copy";
import { RequestCard } from "../components/requests/request-card";
import { RequestDetailDrawer } from "../components/requests/request-detail-drawer";
import { PageHeader } from "../components/ui/page-header";
import { StatusTabs } from "../components/ui/status-tabs";
import { ErrorBlock, LoadingBlock, PageSkeleton } from "../components/ui/states";
import { useHouseContext } from "../lib/house-context";
import {
  useHouseRentalRequestCounts,
  useHouseRentalRequests,
  useRentalRequestActions,
} from "../hooks/use-rental-requests";
import { usePermissions } from "@repo/ui/vite";
import { PERMISSION_CODES } from "@repo/types";

const REQUEST_TABS = [
  { value: "pending", label: "Chờ xử lý" },
  { value: "confirmed", label: "Đã xác nhận" },
  { value: "viewed", label: "Đã xem phòng" },
  { value: "completed", label: "Hoàn tất" },
  { value: "rejected", label: "Từ chối" },
  { value: "canceled", label: "Đã hủy" },
  { value: "no_show", label: "Không đến" },
  { value: "all", label: "Tất cả" },
] as const;

const REQUEST_STATUSES: readonly string[] = REQUEST_TABS.map((tab) => tab.value);

const resolveStatus = (value: string | null): string =>
  value !== null && REQUEST_STATUSES.includes(value) ? value : "all";

const EMPTY_COPY: Record<string, { title: string; description: string }> = {
  pending: {
    title: "Không có yêu cầu chờ xử lý",
    description: "Yêu cầu mới từ khách thuê sẽ xuất hiện ở đây để bạn duyệt.",
  },
  confirmed: {
    title: "Chưa có lịch hẹn nào được xác nhận",
    description: "Xác nhận yêu cầu đang chờ để nhắc khách đến xem phòng.",
  },
  viewed: {
    title: "Chưa có khách nào được đánh dấu đã xem",
    description: "Sau buổi xem phòng, đánh dấu để theo dõi bước tiếp theo.",
  },
  completed: {
    title: "Chưa có yêu cầu hoàn tất",
    description: "Các buổi xem phòng đã xong sẽ được tổng hợp tại đây.",
  },
  rejected: {
    title: "Chưa từ chối yêu cầu nào",
    description: "Các yêu cầu bị từ chối sẽ được lưu lại để tra cứu.",
  },
  canceled: {
    title: "Không có yêu cầu bị hủy",
    description: "Khách hủy lịch hẹn sẽ được ghi nhận ở đây.",
  },
  no_show: {
    title: "Không có khách nào không đến",
    description: "Đánh dấu khách không đến để tránh nhầm lịch hẹn.",
  },
  all: {
    title: "Chưa có yêu cầu thuê nào",
    description: "Khi khách đặt lịch xem phòng, yêu cầu sẽ xuất hiện tại đây.",
  },
};

export function RequestsPage() {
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
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const dateInvalid = from !== "" && to !== "" && from > to;

  const listQuery = useHouseRentalRequests(houseId, {
    status:
      status === "all" ? undefined : (status as RentalRequestStatus),
    from: dateInvalid || from === "" ? undefined : from,
    to: dateInvalid || to === "" ? undefined : to,
  });
  const countsQuery = useHouseRentalRequestCounts(houseId, {
    from: dateInvalid || from === "" ? undefined : from,
    to: dateInvalid || to === "" ? undefined : to,
  });
  const counts = countsQuery.data;
  const actions = useRentalRequestActions(houseId);

  const items = useMemo(
    () => listQuery.data?.pages.flatMap((page) => page.items) ?? [],
    [listQuery.data],
  );

  const [selection, setSelection] = useState<{
    houseId: number | null;
    id: number | null;
    snapshot: HouseRentalRequest | null;
  }>({ houseId: null, id: null, snapshot: null });
  const selectedId = selection.houseId === houseId ? selection.id : null;
  const selectedItem = items.find((item) => item.id === selectedId);
  const selectedSnapshot =
    selection.houseId === houseId && selection.snapshot?.id === selectedId
      ? selection.snapshot
      : null;
  const selected =
    selectedSnapshot !== null &&
    (selectedItem === undefined || selectedSnapshot.updatedAt >= selectedItem.updatedAt)
      ? selectedSnapshot
      : (selectedItem ?? null);

  const [quickConfirm, setQuickConfirm] = useState<{
    request: HouseRentalRequest;
    action: RequestConfirmAction;
  } | null>(null);
  const [quickReject, setQuickReject] = useState<HouseRentalRequest | null>(null);

  const updateSnapshot = (requestId: number, updated: Partial<RentalRequest>) => {
    setSelection((current) => {
      const existing =
        current.snapshot?.id === requestId
          ? current.snapshot
          : items.find((item) => item.id === requestId);
      if (
        current.id !== requestId ||
        current.houseId !== houseId ||
        existing === undefined
      ) {
        return current;
      }
      return {
        ...current,
        snapshot: { ...existing, ...updated, tenant: existing.tenant },
      };
    });
  };

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === "") next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const clearDates = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("from");
    next.delete("to");
    setSearchParams(next, { replace: true });
  };

  if (permissions.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  if (!permissions.has(PERMISSION_CODES.REQUEST_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Yêu cầu thuê" />
        <EmptyState
          icon={<SearchX className="size-5" strokeWidth={1.8} />}
          title="Bạn không có quyền xem yêu cầu thuê"
          description="Liên hệ chủ tài khoản để được cấp quyền quản lý yêu cầu thuê."
        />
      </div>
    );
  }

  if (houseContext.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  const canHandle = permissions.has(PERMISSION_CODES.REQUEST_HANDLE);
  const busy =
    actions.confirm.isPending ||
    actions.reject.isPending ||
    actions.markViewed.isPending ||
    actions.markNoShow.isPending ||
    actions.acceptOccupant.isPending;
  const hasDateFilter = from !== "" || to !== "";
  const emptyCopy = EMPTY_COPY[status] ?? EMPTY_COPY.all;
  const pageTitle = "Yêu cầu thuê";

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
            ? `Duyệt lịch xem phòng và theo dõi tiến trình thuê tại ${house.name}.`
            : "Duyệt lịch xem phòng, xác nhận khách đã đến và theo dõi tiến trình thuê."
        }
        actions={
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
          icon={<Inbox className="size-5" strokeWidth={1.8} />}
          title={
            houseContext.houses.length === 0
              ? "Chưa có nhà trọ nào"
              : "Chọn nhà trọ để xem yêu cầu"
          }
          description={
            houseContext.houses.length === 0
              ? "Tạo nhà trọ đầu tiên để bắt đầu nhận yêu cầu thuê."
              : "Dùng bộ chọn nhà trọ ở thanh trên cùng để xem yêu cầu của từng nhà."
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
              tabs={REQUEST_TABS.map((tab) => {
                const count = counts?.[tab.value];
                return count !== undefined && count > 0
                  ? { ...tab, count }
                  : tab;
              })}
              value={status}
              onValueChange={(next) => setParam("status", next === "all" ? "" : next)}
              ariaLabel="Lọc yêu cầu theo trạng thái"
            />

            <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
              <label className="flex-1 text-xs font-medium text-muted-foreground">
                <span className="mb-1 flex items-center gap-1.5">
                  <CalendarRange className="size-3.5" strokeWidth={1.9} aria-hidden />
                  Từ ngày
                </span>
                <DateField
                  value={from}
                  max={to === "" ? undefined : to}
                  onChange={(value) => setParam("from", value)}
                />
              </label>
              <label className="flex-1 text-xs font-medium text-muted-foreground">
                <span className="mb-1 block">Đến ngày</span>
                <DateField
                  value={to}
                  min={from === "" ? undefined : from}
                  onChange={(value) => setParam("to", value)}
                />
              </label>
              {hasDateFilter ? (
                <Button
                  variant="ghost"
                  size="md"
                  className="sm:mb-px"
                  leftIcon={<X className="size-4" strokeWidth={1.9} />}
                  onClick={clearDates}
                >
                  Xóa ngày
                </Button>
              ) : null}
            </div>

            {dateInvalid ? (
              <p className="mt-2 text-xs font-medium text-destructive" role="alert">
                “Từ ngày” phải trước hoặc bằng “Đến ngày”.
              </p>
            ) : null}
          </div>

          {listQuery.isLoading ? (
            <LoadingBlock label="Đang tải yêu cầu thuê..." variant="list" rows={5} />
          ) : listQuery.isError ? (
            <ErrorBlock
              error={listQuery.error}
              onRetry={() => void listQuery.refetch()}
              retrying={listQuery.isFetching}
              title="Không thể tải yêu cầu thuê"
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<Inbox className="size-5" strokeWidth={1.8} />}
              title={emptyCopy.title}
              description={emptyCopy.description}
              action={
                hasDateFilter || status !== "all" ? (
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {status !== "all" ? (
                      <Button
                        variant="outline"
                        size="md"
                        onClick={() => setParam("status", "")}
                      >
                        Xem tất cả yêu cầu
                      </Button>
                    ) : null}
                    {hasDateFilter ? (
                      <Button variant="outline" size="md" onClick={clearDates}>
                        Xóa bộ lọc ngày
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
                  Đã tải {items.length} yêu cầu
                  {listQuery.hasNextPage ? " · còn yêu cầu khác" : ""}
                </p>
              </div>

              <ul className="space-y-2">
                {items.map((request) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    canHandle={canHandle}
                    busy={busy}
                    onOpen={() => {
                      setSelection({
                        houseId,
                        id: request.id,
                        snapshot: request,
                      });
                    }}
                    onConfirm={() =>
                      setQuickConfirm({ request, action: "confirm" })
                    }
                    onReject={() => setQuickReject(request)}
                    onMarkViewed={() =>
                      setQuickConfirm({ request, action: "viewed" })
                    }
                    onMarkNoShow={() =>
                      setQuickConfirm({ request, action: "no_show" })
                    }
                    onAcceptOccupant={() =>
                      setQuickConfirm({ request, action: "accept_occupant" })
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
                    Tải thêm yêu cầu
                  </Button>
                </div>
              ) : null}
            </>
          )}
        </>
      )}

      <RequestDetailDrawer
        open={selectedId !== null}
        onOpenChange={(next) => {
          if (!next) {
            setSelection({ houseId, id: null, snapshot: null });
          }
        }}
        request={selected}
        canHandle={canHandle}
        busy={busy}
        onConfirm={async (requestId) => {
          const updated = await actions.confirm.mutateAsync(requestId);
          updateSnapshot(requestId, updated);
        }}
        onReject={async (requestId, reason) => {
          const updated = await actions.reject.mutateAsync({ requestId, reason });
          updateSnapshot(requestId, updated);
        }}
        onMarkViewed={async (requestId) => {
          const updated = await actions.markViewed.mutateAsync(requestId);
          updateSnapshot(requestId, updated);
        }}
        onMarkNoShow={async (requestId) => {
          const updated = await actions.markNoShow.mutateAsync(requestId);
          updateSnapshot(requestId, updated);
        }}
        onAcceptOccupant={async (requestId) => {
          const result = await actions.acceptOccupant.mutateAsync(requestId);
          const now = new Date().toISOString();
          updateSnapshot(requestId, {
            status: result.rentalRequest.status,
            handledAt: now,
            updatedAt: now,
          });
        }}
      />

      <ConfirmDialog
        open={quickConfirm !== null}
        onOpenChange={(next) => {
          if (!next) setQuickConfirm(null);
        }}
        title={
          quickConfirm === null
            ? ""
            : REQUEST_CONFIRM_COPY[quickConfirm.action].title
        }
        description={
          quickConfirm === null
            ? undefined
            : REQUEST_CONFIRM_COPY[quickConfirm.action].description
        }
        confirmLabel={
          quickConfirm === null
            ? "Xác nhận"
            : REQUEST_CONFIRM_COPY[quickConfirm.action].confirmLabel
        }
        variant={quickConfirm?.action === "no_show" ? "destructive" : "primary"}
        loading={busy}
        onConfirm={async () => {
          if (quickConfirm === null) return;
          const { request, action } = quickConfirm;
          let updated: Partial<RentalRequest>;
          if (action === "confirm") {
            updated = await actions.confirm.mutateAsync(request.id);
          } else if (action === "viewed") {
            updated = await actions.markViewed.mutateAsync(request.id);
          } else if (action === "no_show") {
            updated = await actions.markNoShow.mutateAsync(request.id);
          } else {
            const result = await actions.acceptOccupant.mutateAsync(request.id);
            const now = new Date().toISOString();
            updated = {
              status: result.rentalRequest.status,
              handledAt: now,
              updatedAt: now,
            };
          }
          updateSnapshot(request.id, updated);
          setQuickConfirm(null);
        }}
      />

      <RejectReasonDialog
        open={quickReject !== null}
        onOpenChange={(next) => {
          if (!next) setQuickReject(null);
        }}
        tenantName={quickReject?.tenant.fullName ?? "Khách thuê"}
        onReject={async (reason) => {
          if (quickReject === null) return;
          const updated = await actions.reject.mutateAsync({
            requestId: quickReject.id,
            reason,
          });
          updateSnapshot(quickReject.id, updated);
        }}
      />
    </div>
  );
}
