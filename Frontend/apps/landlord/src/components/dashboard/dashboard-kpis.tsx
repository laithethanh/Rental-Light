import { Building2, Hourglass, ListChecks, Wallet } from "lucide-react";
import { MetricCard } from "../ui/metric-card";
import { MoneyText } from "../ui/money-text";
import type { DashboardAggregate } from "../../lib/dashboard";
import { formatCount, formatVnd } from "../../lib/format";

export interface DashboardKpisProps {
  aggregate: DashboardAggregate;
  loading: boolean;
}

const percent = (part: number, total: number): number =>
  total <= 0 ? 0 : Math.round((part / total) * 100);

function OccupancyBar({
  occupied,
  available,
  reserved,
  maintenance,
  total,
}: {
  occupied: number;
  available: number;
  reserved: number;
  maintenance: number;
  total: number;
}) {
  if (total <= 0) {
    return <div className="h-2 rounded-full bg-muted" />;
  }

  return (
    <div
      className="flex h-2 overflow-hidden rounded-full bg-muted"
      role="img"
      aria-label={`${occupied} phòng đang thuê, ${available} phòng trống, ${reserved} phòng đã giữ, ${maintenance} phòng bảo trì trên ${total} phòng`}
    >
      <span
        className="bg-finance-received"
        style={{ width: `${(occupied / total) * 100}%` }}
      />
      <span
        className="bg-status-indigo-fg"
        style={{ width: `${(reserved / total) * 100}%` }}
      />
      <span
        className="bg-status-yellow-fg"
        style={{ width: `${(maintenance / total) * 100}%` }}
      />
      <span
        className="bg-muted-foreground/25"
        style={{ width: `${(available / total) * 100}%` }}
      />
    </div>
  );
}

function OccupancyLegend({ aggregate }: { aggregate: DashboardAggregate }) {
  const { rooms } = aggregate;
  const items = [
    { label: "Đang thuê", value: rooms.occupied, dot: "bg-finance-received" },
    { label: "Đã giữ", value: rooms.reserved, dot: "bg-status-indigo-fg" },
    { label: "Bảo trì", value: rooms.maintenance, dot: "bg-status-yellow-fg" },
    {
      label: "Trống",
      value: rooms.available,
      dot: "bg-muted-foreground/30",
    },
  ];

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
      {items.map((item) => (
        <span key={item.label} className="inline-flex items-center gap-1">
          <span className={`size-1.5 rounded-full ${item.dot}`} aria-hidden />
          {item.label}
          <span className="font-semibold text-foreground tabular-nums">
            {formatCount(item.value)}
          </span>
        </span>
      ))}
    </div>
  );
}

export function DashboardKpis({ aggregate, loading }: DashboardKpisProps) {
  const { rooms, receivables, overdueReceivables, payments, overdueBills } =
    aggregate;
  const occupancy = percent(rooms.occupied, rooms.total);
  const roomHint = rooms.known
    ? `${occupancy}% công suất · ${formatCount(rooms.total)} phòng`
    : "Chưa tải được dữ liệu phòng";
  const receivablesHint =
    receivablesKnown(receivables) && receivables.total !== "0.00"
      ? overdueReceivables.total !== "0.00"
        ? `Trong đó ${formatVnd(overdueReceivables.total)} đã quá hạn`
        : "Chưa có khoản nào quá hạn"
      : "Chưa có công nợ cần thu";

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard
        label="Phòng đang thuê"
        loading={loading}
        accent="received"
        icon={<Building2 className="size-[18px]" />}
        value={
          rooms.known ? (
            <span className="tabular-nums">
              {formatCount(rooms.occupied)}
              <span className="text-lg font-semibold text-muted-foreground">
                /{formatCount(rooms.total)}
              </span>
            </span>
          ) : (
            "—"
          )
        }
        hint={roomHint}
        footer={
          rooms.known ? (
            <div className="space-y-2">
              <OccupancyBar
                occupied={rooms.occupied}
                available={rooms.available}
                reserved={rooms.reserved}
                maintenance={rooms.maintenance}
                total={rooms.total}
              />
              <OccupancyLegend aggregate={aggregate} />
              {rooms.failedHouses > 0 ? (
                <p className="text-[11px] text-status-yellow-fg">
                  {formatCount(rooms.failedHouses)} nhà chưa tải được, số liệu
                  có thể thiếu.
                </p>
              ) : null}
            </div>
          ) : (
            <span className="text-status-yellow-fg">
              {rooms.failedHouses} nhà chưa tải được
            </span>
          )
        }
      />

      <MetricCard
        label="Còn phải thu"
        loading={loading}
        accent="outstanding"
        icon={<Wallet className="size-[18px]" />}
        value={
          receivablesKnown(receivables) ? (
            <MoneyText value={receivables.total} tone="outstanding" />
          ) : (
            "—"
          )
        }
        hint={receivablesHint}
        footer={
          receivablesKnown(receivables) ? (
            <span>
              Gồm {formatCount(receivables.knownHouses)} nhà đã tải được
              {receivables.failedHouses > 0
                ? ` · ${receivables.failedHouses} nhà lỗi`
                : ""}
            </span>
          ) : (
            <span className="text-status-yellow-fg">
              Không thể tải công nợ
            </span>
          )
        }
      />

      <MetricCard
        label="Chờ xác nhận"
        loading={loading}
        accent="deposit"
        icon={<Hourglass className="size-[18px]" />}
        value={
          payments.knownHouses > 0 ? (
            <span className="flex flex-wrap items-baseline gap-x-2">
              {formatCount(payments.count)}
              <span className="text-sm font-medium text-muted-foreground">
                giao dịch
              </span>
            </span>
          ) : (
            "—"
          )
        }
        hint={
          payments.count > 0
            ? "Khách đã báo chuyển khoản"
            : "Không có giao dịch chờ duyệt"
        }
        footer={
          payments.knownHouses > 0 ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span>Tổng giá trị</span>
                <MoneyText value={payments.total} tone="deposit" />
              </div>
              {payments.failedHouses > 0 ? (
                <p className="text-[11px] text-status-yellow-fg">
                  {formatCount(payments.failedHouses)} nhà chưa tải được.
                </p>
              ) : null}
            </div>
          ) : (
            <span className="text-status-yellow-fg">
              Không thể tải thanh toán
            </span>
          )
        }
      />

      <MetricCard
        label="Việc cần xử lý"
        loading={loading}
        accent="overdue"
        icon={<ListChecks className="size-[18px]" />}
        value={formatCount(aggregate.tasks.length)}
        hint={
          aggregate.tasks.length > 0
            ? "Ưu tiên hóa đơn, cọc và lịch hẹn"
            : aggregate.taskFailedHouses > 0
              ? "Một số nhà chưa tải được dữ liệu"
              : "Bạn đang xử lý hết việc"
        }
        footer={
          <div className="flex flex-wrap gap-x-3 gap-y-1">
            <span>
              Quá hạn:{" "}
              <span className="font-semibold text-foreground">
                {formatCount(overdueBills.count)}
              </span>
            </span>
            <span>
              Cọc sắp hết hạn:{" "}
              <span className="font-semibold text-foreground">
                {formatCount(aggregate.expiringDeposits.count)}
              </span>
            </span>
            {aggregate.taskFailedHouses > 0 ? (
              <span className="text-status-yellow-fg">
                {formatCount(aggregate.taskFailedHouses)} nhà lỗi
              </span>
            ) : null}
          </div>
        }
      />
    </div>
  );
}

const receivablesKnown = (value: {
  knownHouses: number;
  failedHouses: number;
}): boolean => value.knownHouses > 0;
