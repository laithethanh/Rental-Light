import type { MaintenancePriority, MaintenanceStatus } from "@repo/types";
import { Button, EmptyState, StatusBadge } from "@repo/ui";
import { Select } from "../components/ui/select";
import {
  CalendarDays,
  MessageSquare,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { MaintenanceDetailDrawer } from "../components/maintenance/maintenance-detail-drawer";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { StatusTabs } from "../components/ui/status-tabs";
import { SubscriptionLockBanner } from "../components/ui/subscription-lock-banner";
import { useHouseMaintenanceRequests } from "../hooks/use-maintenance";
import { useHouseWritable } from "../hooks/use-house-writable";
import { usePermissions } from "../hooks/use-permissions";
import {
  displayOrDash,
  formatDateTimeValue,
} from "../lib/format";
import { useHouseContext } from "../lib/house-context";
import { PERMISSION_CODES } from "../lib/permissions";

const STATUS_TABS: ReadonlyArray<{
  value: MaintenanceStatus | "all";
  label: string;
}> = [
  { value: "all", label: "Tất cả" },
  { value: "open", label: "Mới gửi" },
  { value: "assigned", label: "Đã phân công" },
  { value: "processing", label: "Đang xử lý" },
  { value: "fixed", label: "Đã sửa xong" },
  { value: "rejected", label: "Bị từ chối" },
  { value: "canceled", label: "Đã hủy" },
];

const PRIORITY_OPTIONS: ReadonlyArray<{
  value: MaintenancePriority | "";
  label: string;
}> = [
  { value: "", label: "Tất cả mức ưu tiên" },
  { value: "low", label: "Thấp" },
  { value: "medium", label: "Trung bình" },
  { value: "high", label: "Cao" },
  { value: "urgent", label: "Khẩn cấp" },
];

const PRIORITY_RANK: Record<MaintenancePriority, number> = {
  urgent: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const CLOSED_MAINTENANCE_STATUSES = new Set<MaintenanceStatus>([
  "fixed",
  "rejected",
  "canceled",
]);

const STALE_MS = 2 * 24 * 60 * 60 * 1000;

const isStaleUnresolved = (
  status: MaintenanceStatus,
  createdAt: string,
): boolean =>
  !CLOSED_MAINTENANCE_STATUSES.has(status) &&
  Date.now() - new Date(createdAt).getTime() > STALE_MS;

export function MaintenancePage() {
  const params = useParams();
  const { houses, selectedHouseId, selectedHouse, selectHouse } =
    useHouseContext();
  const permissions = usePermissions();

  const routeHouseId = Number(params.houseId);
  const isHouseScoped = Number.isInteger(routeHouseId) && routeHouseId > 0;
  const houseId = isHouseScoped ? routeHouseId : selectedHouseId;

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.MAINTENANCE_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Sự cố & bảo trì" />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền xem yêu cầu bảo trì."
        />
      </div>
    );
  }

  if (houseId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Sự cố & bảo trì" />
        <EmptyState
          icon={<Wrench className="size-5" strokeWidth={1.8} />}
          title="Chưa chọn nhà"
          description="Chọn một nhà trọ để xem và xử lý yêu cầu bảo trì."
        />
      </div>
    );
  }

  return (
    <MaintenanceContent
      houseId={houseId}
      houseName={
        selectedHouse !== null && selectedHouse.id === houseId
          ? selectedHouse.name
          : "Nhà trọ"
      }
      isHouseScoped={isHouseScoped}
      houses={houses}
      onSelectHouse={selectHouse}
    />
  );
}

function MaintenanceContent({
  houseId,
  houseName,
  isHouseScoped,
  houses,
  onSelectHouse,
}: {
  houseId: number;
  houseName: string;
  isHouseScoped: boolean;
  houses: { id: number; name: string }[];
  onSelectHouse: (houseId: number) => void;
}) {
  const navigate = useNavigate();
  const permissions = usePermissions();
  const subscription = useHouseWritable(houseId);
  const locked = subscription.locked;
  const canManage = permissions.has(PERMISSION_CODES.MAINTENANCE_MANAGE);
  const canBill = permissions.has(PERMISSION_CODES.BILL_MANAGE);

  const [status, setStatus] = useState<MaintenanceStatus | "all">("all");
  const [priority, setPriority] = useState<MaintenancePriority | "">("");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const filters = useMemo(
    () => ({
      ...(status === "all" ? {} : { status }),
      ...(priority === "" ? {} : { priority }),
    }),
    [priority, status],
  );

  const query = useHouseMaintenanceRequests(houseId, filters);
  const requests = useMemo(
    () => (query.data?.pages ?? []).flatMap((page) => page.data),
    [query.data],
  );
  const sortedRequests = useMemo(
    () =>
      [...requests].sort((left, right) => {
        const leftClosed = CLOSED_MAINTENANCE_STATUSES.has(left.status) ? 1 : 0;
        const rightClosed = CLOSED_MAINTENANCE_STATUSES.has(right.status)
          ? 1
          : 0;
        if (leftClosed !== rightClosed) return leftClosed - rightClosed;

        if (leftClosed === 0) {
          const priorityDiff =
            PRIORITY_RANK[left.priority] - PRIORITY_RANK[right.priority];
          if (priorityDiff !== 0) return priorityDiff;
          return left.createdAt.localeCompare(right.createdAt);
        }

        return right.createdAt.localeCompare(left.createdAt);
      }),
    [requests],
  );
  const totalCount = query.data?.pages[0]?.pagination?.total ?? requests.length;

  useEffect(() => {
    setSelectedId(null);
  }, [houseId]);

  const billHref = (billId: number) =>
    isHouseScoped
      ? `/houses/${houseId}/bills/${billId}`
      : `/bills/${billId}`;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={
          isHouseScoped
            ? [
                { label: "Nhà trọ", to: "/houses" },
                { label: houseName, to: `/houses/${houseId}?tab=overview` },
                { label: "Sự cố & bảo trì" },
              ]
            : [
                { label: "Nhà trọ", to: "/houses" },
                { label: "Sự cố & bảo trì" },
              ]
        }
        title="Sự cố & bảo trì"
        description={
          isHouseScoped
            ? `Theo dõi và xử lý sự cố của ${houseName}.`
            : `Danh sách yêu cầu bảo trì của ${houseName}.`
        }
      />

      {locked ? (
        <SubscriptionLockBanner description="Gia hạn gói để tiếp tục phân công và xử lý sự cố của nhà này." />
      ) : null}

      <StatusTabs
        tabs={STATUS_TABS.map((tab) => ({ value: tab.value, label: tab.label }))}
        value={status}
        onValueChange={(value) => setStatus(value as MaintenanceStatus | "all")}
        ariaLabel="Lọc yêu cầu bảo trì theo trạng thái"
      />

      <div className="surface-panel flex flex-wrap items-center gap-2 p-3">
        {!isHouseScoped && houses.length > 1 ? (
          <Select
            label="Chọn nhà"
            value={houseId}
            onChange={(event) => onSelectHouse(Number(event.target.value))}
          >
            {houses.map((house) => (
              <option key={house.id} value={house.id}>
                {house.name}
              </option>
            ))}
          </Select>
        ) : null}

        <Select
          label="Mức ưu tiên"
          value={priority}
          onChange={(event) =>
            setPriority(event.target.value as MaintenancePriority | "")
          }
        >
          {PRIORITY_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>

        {status !== "all" || priority !== "" ? (
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setStatus("all");
              setPriority("");
            }}
          >
            Xóa lọc
          </Button>
        ) : null}

        <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarDays className="size-3.5" strokeWidth={1.9} aria-hidden />
          {totalCount} yêu cầu
        </span>
      </div>

      {query.isLoading ? (
        <PageSkeleton showMetrics={false} />
      ) : query.isError ? (
        <ErrorBlock
          error={query.error}
          title="Không tải được yêu cầu bảo trì"
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={<Wrench className="size-5" strokeWidth={1.8} />}
          title={
            status !== "all" || priority !== ""
              ? "Không có yêu cầu phù hợp"
              : "Chưa có yêu cầu bảo trì"
          }
          description={
            status !== "all" || priority !== ""
              ? "Thử đổi bộ lọc trạng thái hoặc mức ưu tiên."
              : "Yêu cầu do người thuê gửi sẽ xuất hiện tại đây."
          }
          action={
            status !== "all" || priority !== "" ? (
              <Button
                variant="outline"
                onClick={() => {
                  setStatus("all");
                  setPriority("");
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ul className="space-y-2.5">
            {sortedRequests.map((request) => (
              <li key={request.id}>
                <button
                  type="button"
                  className="surface-panel flex w-full flex-col gap-3 p-4 text-left transition-colors hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:flex-row sm:items-center"
                  onClick={() => setSelectedId(request.id)}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-foreground">
                        {request.title}
                      </h3>
                      <StatusBadge
                        domain="maintenance_priority"
                        status={request.priority}
                      />
                      <StatusBadge domain="maintenance" status={request.status} />
                      {isStaleUnresolved(request.status, request.createdAt) ? (
                        <span className="rounded-md bg-status-red-bg/60 px-1.5 py-0.5 text-[10px] font-semibold text-status-red-fg">
                          Quá 2 ngày
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {request.description?.trim()
                        ? request.description
                        : "Không có mô tả."}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>Phòng {request.roomNumber}</span>
                      <span>{displayOrDash(request.tenantName)}</span>
                      <span>{formatDateTimeValue(request.createdAt)}</span>
                      {request.assigneeName !== null ? (
                        <span>Xử lý: {request.assigneeName}</span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare className="size-3.5" aria-hidden />
                      {request.commentCount}
                    </span>
                    <span>{request.imageCount} ảnh</span>
                  </div>
                </button>
              </li>
            ))}
          </ul>

          {query.hasNextPage ? (
            <div className="flex justify-center pt-1">
              <Button
                variant="outline"
                loading={query.isFetchingNextPage}
                onClick={() => void query.fetchNextPage()}
              >
                Tải thêm yêu cầu
              </Button>
            </div>
          ) : null}
        </>
      )}

      <MaintenanceDetailDrawer
        requestId={selectedId}
        houseId={houseId}
        open={selectedId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        canManage={canManage}
        canBill={canBill}
        locked={locked}
        onOpenBill={(billId) => navigate(billHref(billId))}
      />
    </div>
  );
}
