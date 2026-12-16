import type { MoveOutRequestStatus } from "@repo/types";
import { Button, EmptyState, StatusBadge } from "@repo/ui";
import { Select } from "../components/ui/select";
import { DoorOpen, RefreshCw, ShieldAlert, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { MoveOutRequestList } from "../components/move-outs/move-out-request-list";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { SubscriptionLockBanner } from "../components/ui/subscription-lock-banner";
import { useHouseMoveOutAggregate } from "../hooks/use-move-outs";
import { useHouseWritable } from "../hooks/use-house-writable";
import { usePermissions } from "../hooks/use-permissions";
import { displayOrDash } from "../lib/format";
import { useHouseContext } from "../lib/house-context";
import { PERMISSION_CODES } from "../lib/permissions";

export function MoveOutsPage() {
  const params = useParams();
  const { houses, selectedHouseId, selectedHouse, selectHouse } =
    useHouseContext();
  const permissions = usePermissions();

  const routeHouseId = Number(params.houseId);
  const isHouseScoped = Number.isInteger(routeHouseId) && routeHouseId > 0;
  const houseId = isHouseScoped ? routeHouseId : selectedHouseId;

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.MOVE_OUT_HANDLE)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Trả phòng" />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền xử lý yêu cầu trả phòng."
        />
      </div>
    );
  }

  if (houseId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Trả phòng" />
        <EmptyState
          icon={<DoorOpen className="size-5" strokeWidth={1.8} />}
          title="Chưa chọn nhà"
          description="Chọn một nhà trọ để xem yêu cầu trả phòng."
        />
      </div>
    );
  }

  return (
    <MoveOutsContent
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

function MoveOutsContent({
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
  const query = useHouseMoveOutAggregate(houseId);
  const subscription = useHouseWritable(houseId);
  const locked = subscription.locked;
  const permissions = usePermissions();
  const canHandle = permissions.has(PERMISSION_CODES.MOVE_OUT_HANDLE);
  const [statusFilter, setStatusFilter] = useState<MoveOutRequestStatus | "all">(
    "all",
  );
  const contractsHref = isHouseScoped
    ? `/houses/${houseId}/contracts`
    : "/contracts";

  const entries = useMemo(
    () => query.data?.entries ?? [],
    [query.data],
  );
  const filteredEntries = useMemo(
    () =>
      entries
        .map((entry) => ({
          ...entry,
          data: entry.data.filter(
            (request) =>
              statusFilter === "all" || request.status === statusFilter,
          ),
        }))
        .filter((entry) => entry.data.length > 0),
    [entries, statusFilter],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={
          isHouseScoped
            ? [
                { label: "Nhà trọ", to: "/houses" },
                { label: houseName, to: `/houses/${houseId}?tab=overview` },
                { label: "Trả phòng" },
              ]
            : [
                { label: "Nhà trọ", to: "/houses" },
                { label: "Trả phòng" },
              ]
        }
        title="Trả phòng"
        description={`Duyệt yêu cầu trả phòng và chuyển sang quyết toán hợp đồng tại ${houseName}.`}
        actions={
          <Button
            variant="outline"
            leftIcon={<RefreshCw />}
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Làm mới
          </Button>
        }
      />

      {locked ? (
        <SubscriptionLockBanner description="Gia hạn gói để tiếp tục duyệt yêu cầu trả phòng của nhà này." />
      ) : null}

      {!isHouseScoped && houses.length > 1 ? (
        <div className="surface-panel p-3">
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
        </div>
      ) : null}

      <div className="surface-panel p-3">
        <Select
          label="Lọc trạng thái"
          value={statusFilter}
          onChange={(event) =>
            setStatusFilter(event.target.value as MoveOutRequestStatus | "all")
          }
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="pending">Chờ duyệt</option>
          <option value="approved">Đã duyệt</option>
          <option value="rejected">Bị từ chối</option>
          <option value="completed">Đã hoàn tất</option>
          <option value="canceled">Đã hủy</option>
        </Select>
      </div>

      {query.isLoading ? (
        <PageSkeleton showMetrics={false} />
      ) : query.isError ? (
        <ErrorBlock
          error={query.error}
          title="Không tải được yêu cầu trả phòng"
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : query.data?.tooMany === true ? (
        <EmptyState
          icon={<DoorOpen className="size-5" strokeWidth={1.8} />}
          title="Nhà có nhiều hợp đồng"
          description={`Nhà này có ${query.data.total} hợp đồng, vượt quá giới hạn tổng hợp tự động (30). Vui lòng mở danh sách hợp đồng và chọn hợp đồng cần xử lý trả phòng.`}
          action={
            <Link to={contractsHref}>
              <Button variant="outline">Chọn hợp đồng</Button>
            </Link>
          }
        />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<DoorOpen className="size-5" strokeWidth={1.8} />}
          title="Chưa có yêu cầu trả phòng"
          description="Yêu cầu trả phòng của người thuê sẽ xuất hiện tại đây."
        />
      ) : (
        <div className="space-y-4">
          {query.data !== undefined && query.data.failed > 0 ? (
            <p className="rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/40 px-3 py-2 text-xs text-status-yellow-fg">
              Không tải được dữ liệu của {query.data.failed} hợp đồng. Kết quả
              hiển thị có thể chưa đầy đủ.
            </p>
          ) : null}

          {filteredEntries.length === 0 ? (
            <EmptyState
              icon={<DoorOpen className="size-5" strokeWidth={1.8} />}
              title="Không có yêu cầu phù hợp"
              description="Thử chọn trạng thái khác để xem yêu cầu trả phòng."
            />
          ) : null}

          {filteredEntries.map(({ contract }) => {
            const contractHref =
              isHouseScoped
                ? `/houses/${houseId}/contracts/${contract.id}`
                : `/contracts/${contract.id}`;
            const handoversHref = `${contractHref}?tab=handovers`;
            const settlementHref =
              isHouseScoped
                ? `/houses/${houseId}/contracts/${contract.id}/settlement`
                : `/contracts/${contract.id}/settlement`;

            return (
              <section key={contract.id} className="surface-panel p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={contractHref}
                        className="font-mono text-sm font-semibold text-primary hover:underline"
                      >
                        {contract.contractCode}
                      </Link>
                      <StatusBadge domain="contract" status={contract.status} />
                    </div>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span>Phòng {contract.room.roomNumber}</span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="size-3.5" aria-hidden />
                        {displayOrDash(contract.tenant.fullName)}
                      </span>
                      <span>{displayOrDash(contract.tenant.phone)}</span>
                    </p>
                  </div>
                  <Link
                    to={contractHref}
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Xem hợp đồng
                  </Link>
                </div>

                <MoveOutRequestList
                  contractId={contract.id}
                  houseId={houseId}
                  canHandle={canHandle}
                  locked={locked}
                  handoversHref={handoversHref}
                  settlementHref={settlementHref}
                  statusFilter={statusFilter}
                />
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
