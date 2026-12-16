import { Button, EmptyState, StatusBadge } from "@repo/ui";
import { Select } from "../components/ui/select";
import { RefreshCw, Scale, ShieldAlert } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { SubscriptionLockBanner } from "../components/ui/subscription-lock-banner";
import { useHouseSettlementAggregate } from "../hooks/use-settlements";
import { useHouseWritable } from "../hooks/use-house-writable";
import { usePermissions } from "../hooks/use-permissions";
import { displayOrDash, formatVnd } from "../lib/format";
import { useHouseContext } from "../lib/house-context";
import { PERMISSION_CODES } from "../lib/permissions";

export function SettlementsPage() {
  const params = useParams();
  const { houses, selectedHouseId, selectedHouse, selectHouse } =
    useHouseContext();
  const permissions = usePermissions();

  const routeHouseId = Number(params.houseId);
  const isHouseScoped = Number.isInteger(routeHouseId) && routeHouseId > 0;
  const houseId = isHouseScoped ? routeHouseId : selectedHouseId;

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.SETTLEMENT_MANAGE)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Quyết toán" />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền quản lý quyết toán hợp đồng."
        />
      </div>
    );
  }

  if (houseId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Quyết toán" />
        <EmptyState
          icon={<Scale className="size-5" strokeWidth={1.8} />}
          title="Chưa chọn nhà"
          description="Chọn một nhà trọ để xem các bản quyết toán hợp đồng."
        />
      </div>
    );
  }

  return (
    <SettlementsContent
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

function SettlementsContent({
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
  const query = useHouseSettlementAggregate(houseId);
  const subscription = useHouseWritable(houseId);
  const locked = subscription.locked;
  const contractsHref = isHouseScoped
    ? `/houses/${houseId}/contracts`
    : "/contracts";

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={
          isHouseScoped
            ? [
                { label: "Nhà trọ", to: "/houses" },
                { label: houseName, to: `/houses/${houseId}?tab=overview` },
                { label: "Quyết toán" },
              ]
            : [
                { label: "Nhà trọ", to: "/houses" },
                { label: "Quyết toán" },
              ]
        }
        title="Quyết toán"
        description={`Các bản quyết toán hợp đồng của ${houseName}. Lập quyết toán mới từ trang chi tiết hợp đồng.`}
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
        <SubscriptionLockBanner description="Gói quản lý đã khóa. Bạn vẫn có thể xem nhưng chưa thể tiếp tục xử lý quyết toán." />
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

      {query.isLoading ? (
        <PageSkeleton showMetrics={false} />
      ) : query.isError ? (
        <ErrorBlock
          error={query.error}
          title="Không tải được danh sách quyết toán"
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : query.data?.tooMany === true ? (
        <EmptyState
          icon={<Scale className="size-5" strokeWidth={1.8} />}
          title="Nhà có nhiều hợp đồng"
          description={`Nhà này có ${query.data.total} hợp đồng, vượt quá giới hạn tổng hợp tự động (30). Vui lòng chọn hợp đồng trong danh sách để xem hoặc lập quyết toán.`}
          action={
            <Link to={contractsHref}>
              <Button variant="outline">Chọn hợp đồng</Button>
            </Link>
          }
        />
      ) : query.data === undefined || query.data.entries.length === 0 ? (
        <EmptyState
          icon={<Scale className="size-5" strokeWidth={1.8} />}
          title="Chưa có bản quyết toán"
          description="Mở hợp đồng đủ điều kiện để lập bản quyết toán đầu tiên."
          action={
            <Link to={contractsHref}>
              <Button variant="outline">Danh sách hợp đồng</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {query.data.failed > 0 ? (
            <p className="rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/40 px-3 py-2 text-xs text-status-yellow-fg">
              Không tải được dữ liệu của {query.data.failed} hợp đồng. Kết quả
              hiển thị có thể chưa đầy đủ.
            </p>
          ) : null}

          <ul className="space-y-2.5">
            {query.data.entries.map(({ contract, data }) => {
              const settlement = data as NonNullable<typeof data>;
              const contractHref = isHouseScoped
                ? `/houses/${houseId}/contracts/${contract.id}`
                : `/contracts/${contract.id}`;
              const settlementHref = `${contractHref}/settlement`;
              return (
                <li key={contract.id}>
                  <Link
                    to={settlementHref}
                    className="surface-panel block p-4 transition-colors hover:bg-muted/30"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-primary">
                            {contract.contractCode}
                          </span>
                          <StatusBadge
                            domain="settlement"
                            status={settlement.status}
                          />
                          <StatusBadge domain="contract" status={contract.status} />
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Phòng {contract.room.roomNumber} ·{" "}
                          {displayOrDash(contract.tenant.fullName)}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-x-5 gap-y-2 text-right text-xs">
                        <div>
                          <p className="text-muted-foreground">Hoàn cọc</p>
                          <p className="money font-semibold text-finance-received">
                            {formatVnd(settlement.refundAmount)}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Còn phải thu</p>
                          <p className="money font-semibold text-finance-outstanding">
                            {formatVnd(settlement.amountDue)}
                          </p>
                        </div>
                      </div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
