import { propertyTypeLabel } from "@repo/formatters";
import type { House } from "@repo/types";
import { StatusBadge } from "@repo/ui";
import { ArrowUpRight, Building2, DoorOpen, Eye } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";
import {
  formatCount,
  formatHouseLocation,
  formatRelative,
  getInitials,
} from "../../lib/format";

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

export interface HouseCardProps {
  house: House;
}

export function HouseCard({ house }: HouseCardProps) {
  return (
    <article className="group surface-panel flex flex-col overflow-hidden transition-shadow hover:shadow-md">
      <div
        className={cn(
          "relative h-28 overflow-hidden bg-gradient-to-br",
          gradientFor(house.id),
        )}
      >
        <Building2
          className="absolute -right-4 -bottom-7 size-32 text-white/12"
          strokeWidth={1.1}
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
        <div className="absolute right-4 bottom-3 left-4">
          <h3 className="truncate text-base font-bold text-white drop-shadow-sm">
            {house.name}
          </h3>
          {house.hiddenByAdmin ? (
            <p className="mt-0.5 text-[11px] font-medium text-white/80">
              Đang bị quản trị viên ẩn
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="space-y-1.5">
          <span className="inline-flex w-fit rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {propertyTypeLabel(house.propertyType)}
          </span>
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {formatHouseLocation(house)}
          </p>
        </div>

        <dl className="grid grid-cols-2 gap-2 border-t border-border pt-3 text-xs">
          <div>
            <dt className="text-muted-foreground">Lượt xem</dt>
            <dd className="mt-0.5 flex items-center gap-1 font-semibold text-foreground tabular-nums">
              <Eye className="size-3.5 text-muted-foreground" strokeWidth={1.8} aria-hidden />
              {formatCount(house.viewCount)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Cập nhật</dt>
            <dd className="mt-0.5 font-semibold text-foreground">
              {formatRelative(house.updatedAt)}
            </dd>
          </div>
        </dl>

        {house.listingStatus === "rejected" && house.rejectReason !== null ? (
          <p className="rounded-lg bg-status-red-bg/60 px-2.5 py-2 text-[11px] leading-relaxed text-status-red-fg">
            {house.rejectReason}
          </p>
        ) : null}

        <div className="mt-auto flex items-center gap-2 pt-1">
          <Link
            to={`/houses/${house.id}`}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground transition-colors outline-none hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring"
          >
            Quản lý nhà
            <ArrowUpRight className="size-3.5" strokeWidth={2} aria-hidden />
          </Link>
          <Link
            to={`/houses/${house.id}/rooms`}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            <DoorOpen className="size-3.5" strokeWidth={1.8} aria-hidden />
            Phòng
          </Link>
        </div>
      </div>
    </article>
  );
}
