import { StatusBadge } from "@repo/ui";
import type { House } from "@repo/types";
import {
  ArrowUpRight,
  Building2,
  DoorOpen,
  MapPin,
  Plus,
  Wallet,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";
import {
  countHouseTasks,
  getRoomBreakdown,
  type DashboardAggregate,
  type HouseSnapshot,
} from "../../lib/dashboard";
import {
  formatCount,
  formatHouseLocation,
  getInitials,
} from "../../lib/format";
import { MoneyText } from "../ui/money-text";

const COVER_GRADIENTS = [
  "from-[#1d4ed8] via-[#2563eb] to-[#0ea5e9]",
  "from-[#0f766e] via-[#0d9488] to-[#22c55e]",
  "from-[#6d28d9] via-[#7c3aed] to-[#c026d3]",
  "from-[#b45309] via-[#ea580c] to-[#f59e0b]",
  "from-[#1e3a8a] via-[#1d4ed8] to-[#4338ca]",
  "from-[#be123c] via-[#e11d48] to-[#fb7185]",
];

const gradientFor = (houseId: number): string =>
  COVER_GRADIENTS[houseId % COVER_GRADIENTS.length] ?? COVER_GRADIENTS[0]!;

function OccupancyBar({
  occupied,
  total,
}: {
  occupied: number;
  total: number;
}) {
  const ratio = total <= 0 ? 0 : Math.round((occupied / total) * 100);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">Công suất phòng</span>
        <span className="font-semibold text-foreground tabular-nums">
          {formatCount(occupied)}/{formatCount(total)} · {ratio}%
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <span
          className="block h-full rounded-full bg-gradient-to-r from-finance-received to-primary"
          style={{ width: `${ratio}%` }}
        />
      </div>
    </div>
  );
}

function HouseCard({
  house,
  snapshot,
  taskCount,
}: {
  house: House;
  snapshot: HouseSnapshot | undefined;
  taskCount: number;
}) {
  const rooms = getRoomBreakdown(snapshot);
  const outstanding = snapshot?.receivables.data?.totalDue ?? null;
  const receivablesFailed =
    snapshot === undefined || snapshot.receivables.data === null;

  return (
    <article className="group surface-panel overflow-hidden transition-shadow hover:shadow-md">
      <div
        className={cn(
          "relative h-24 overflow-hidden bg-gradient-to-br",
          gradientFor(house.id),
        )}
      >
        <Building2
          className="absolute -right-3 -bottom-6 size-28 text-white/15"
          strokeWidth={1.2}
          aria-hidden
        />
        <span className="absolute top-3 left-4 inline-flex size-10 items-center justify-center rounded-xl bg-white/15 text-sm font-bold text-white ring-1 ring-white/25 backdrop-blur-sm">
          {getInitials(house.name)}
        </span>
        <div className="absolute top-3 right-3">
          <StatusBadge
            domain="listing"
            status={house.listingStatus}
            className="border border-white/25 shadow-sm"
          />
        </div>
        <div className="absolute bottom-3 left-4 right-4">
          <h3 className="truncate text-base font-bold text-white drop-shadow-sm">
            {house.name}
          </h3>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
          <MapPin className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} aria-hidden />
          <span className="line-clamp-2">{formatHouseLocation(house)}</span>
        </p>

        {rooms !== null ? (
          <OccupancyBar occupied={rooms.occupied} total={rooms.total} />
        ) : (
          <p className="rounded-lg bg-status-yellow-bg/50 px-2.5 py-2 text-[11px] text-status-yellow-fg">
            Chưa tải được tình trạng phòng
          </p>
        )}

        <div className="grid grid-cols-2 gap-2 border-t border-border pt-3">
          <div>
            <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              Còn phải thu
            </p>
            {receivablesFailed ? (
              <p className="mt-0.5 text-sm font-semibold text-status-yellow-fg">
                Chưa tải được
              </p>
            ) : (
              <MoneyText
                value={outstanding}
                tone="outstanding"
                withSymbol={false}
                className="mt-0.5 block truncate text-sm font-semibold tabular-nums"
              />
            )}
          </div>
          <div>
            <p className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
              Việc cần xử lý
            </p>
            <p className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-foreground tabular-nums">
              <Wallet className="size-3.5 text-muted-foreground" strokeWidth={1.8} aria-hidden />
              {formatCount(taskCount)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <Link
            to={`/houses/${house.id}`}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors outline-none hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring"
          >
            Mở nhà
            <ArrowUpRight className="size-3.5" strokeWidth={2} aria-hidden />
          </Link>
          <Link
            to={`/houses/${house.id}/rooms`}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            <DoorOpen className="size-3.5" strokeWidth={1.8} aria-hidden />
            Xem phòng
          </Link>
        </div>
      </div>
    </article>
  );
}

export interface HousePortfolioProps {
  houses: House[];
  trackedHouses: House[];
  snapshots: HouseSnapshot[];
  aggregate: DashboardAggregate;
  loading: boolean;
}

export function HousePortfolio({
  houses,
  trackedHouses,
  snapshots,
  aggregate,
  loading,
}: HousePortfolioProps) {
  const snapshotByHouseId = new Map(
    snapshots.map((snapshot) => [snapshot.house.id, snapshot]),
  );

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            Danh mục nhà
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Tình trạng phòng, công nợ và việc cần xử lý theo từng nhà
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {houses.length > trackedHouses.length ? (
            <p className="rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
              Đang tổng hợp {trackedHouses.length}/{houses.length} nhà
            </p>
          ) : null}
          <Link
            to="/houses?action=create"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus className="size-3.5" strokeWidth={2} aria-hidden />
            Thêm nhà
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="surface-panel overflow-hidden">
              <div className="h-24 animate-pulse bg-muted" />
              <div className="space-y-3 p-4">
                <div className="h-3 w-3/4 animate-pulse rounded bg-muted" />
                <div className="h-2 w-full animate-pulse rounded bg-muted" />
                <div className="h-10 w-full animate-pulse rounded bg-muted" />
              </div>
            </div>
          ))}
        </div>
      ) : trackedHouses.length === 0 ? (
        <div className="surface-panel flex flex-col items-center px-5 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
            <Building2 className="size-5" strokeWidth={1.8} aria-hidden />
          </span>
          <h3 className="mt-3 text-sm font-semibold text-foreground">
            Chưa có nhà nào
          </h3>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
            Thêm nhà trọ đầu tiên để bắt đầu quản lý phòng, hợp đồng và hóa đơn.
          </p>
          <Link
            to="/houses?action=create"
            className="mt-4 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
          >
            Tạo nhà đầu tiên
            <ArrowUpRight className="size-3.5" strokeWidth={2} aria-hidden />
          </Link>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {trackedHouses.map((house) => (
            <HouseCard
              key={house.id}
              house={house}
              snapshot={snapshotByHouseId.get(house.id)}
              taskCount={countHouseTasks(aggregate.tasks, house.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
