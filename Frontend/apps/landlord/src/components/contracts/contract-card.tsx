import type { ContractSummary } from "@repo/types";
import { StatusBadge } from "@repo/ui";
import { ArrowUpRight, CalendarClock, DoorOpen, Home, User } from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";
import {
  displayOrDash,
  formatContractEndDate,
  formatDateValue,
  formatVnd,
  remainingDaysLabel,
} from "../../lib/format";

export interface ContractCardProps {
  contract: ContractSummary;
  houseId?: number | null;
  className?: string;
}

export function ContractCard({ contract, houseId, className }: ContractCardProps) {
  const detailPath =
    houseId === undefined || houseId === null
      ? `/contracts/${contract.id}`
      : `/houses/${houseId}/contracts/${contract.id}`;

  const remaining =
    contract.status === "active" ? remainingDaysLabel(contract.endDate) : null;
  const endingSoon =
    contract.status === "active" &&
    (() => {
      const match = remaining === null ? null : remaining.match(/\d+/);
      const days = match === null ? null : Number(match[0]);
      return days !== null && days <= contract.noticeDays;
    })();

  return (
    <Link
      to={detailPath}
      className={cn(
        "group surface-panel relative flex flex-col gap-4 overflow-hidden p-4 transition-all duration-200 data-row-hover hover:-translate-y-0.5 hover:border-primary/40 sm:p-5",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "absolute inset-y-0 left-0 w-1",
          contract.status === "active" && "bg-status-green-fg/70",
          contract.status === "pending_signature" &&
            "bg-status-yellow-fg/70",
          contract.status === "draft" && "bg-status-gray-fg/50",
          contract.status === "terminated" && "bg-status-red-fg/70",
          (contract.status === "finished" || contract.status === "liquidated") &&
            "bg-border",
        )}
      />

      <div className="flex items-start justify-between gap-3 pl-2">
        <div className="min-w-0">
          <p className="font-mono text-xs tracking-wide text-muted-foreground">
            {contract.contractCode}
          </p>
          <h3 className="mt-1 flex items-center gap-1.5 truncate text-[15px] font-semibold text-foreground">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
              <User className="size-4" strokeWidth={1.9} aria-hidden />
            </span>
            <span className="truncate">
              {displayOrDash(contract.tenant.fullName)}
            </span>
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            {displayOrDash(contract.tenant.phone)}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <StatusBadge domain="contract" status={contract.status} />
          <ArrowUpRight
            className="size-4 text-muted-foreground/50 transition-colors group-hover:text-primary"
            strokeWidth={1.9}
            aria-hidden
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <DoorOpen className="size-3.5" strokeWidth={1.9} aria-hidden />
          Phòng {contract.room.roomNumber}
        </span>
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <Home className="size-3.5 shrink-0" strokeWidth={1.9} aria-hidden />
          <span className="truncate">{contract.room.house.name}</span>
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 pl-2 sm:grid-cols-3">
        <div>
          <p className="text-[11px] text-muted-foreground">Giá thuê / tháng</p>
          <p className="money text-sm font-semibold text-finance-received">
            {formatVnd(contract.monthlyRent)}
          </p>
        </div>
        <div>
          <p className="text-[11px] text-muted-foreground">Tiền cọc</p>
          <p className="money text-sm font-semibold text-finance-deposit">
            {formatVnd(contract.depositAmount)}
          </p>
        </div>
        <div className="col-span-2 sm:col-span-1">
          <p className="text-[11px] text-muted-foreground">Kỳ thanh toán</p>
          <p className="text-sm font-semibold text-foreground">
            {contract.paymentCycle} tháng
          </p>
        </div>
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 pl-2 text-xs">
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <CalendarClock className="size-3.5" strokeWidth={1.9} aria-hidden />
          {formatDateValue(contract.startDate)} –{" "}
          {formatContractEndDate(contract.endDate)}
        </span>
        {remaining !== null ? (
          <span
            className={cn(
              "rounded-full px-2 py-0.5 font-medium",
              endingSoon
                ? "bg-status-yellow-bg text-status-yellow-fg"
                : "bg-muted text-muted-foreground",
            )}
          >
            {remaining}
          </span>
        ) : null}
      </div>
    </Link>
  );
}
