import type { HouseDeposit } from "@repo/types";
import { Button, StatusBadge } from "@repo/ui";
import { ChevronRight, HandCoins, Phone } from "lucide-react";
import { cn } from "../../lib/cn";
import { displayOrDash, formatRelative } from "../../lib/format";
import { MoneyText } from "../ui/money-text";
import { CountdownBadge } from "./countdown-badge";

export interface DepositCardProps {
  deposit: HouseDeposit;
  onOpen: () => void;
  canManage?: boolean;
}

export function DepositCard({
  deposit,
  onOpen,
  canManage = false,
}: DepositCardProps) {
  const isPending = deposit.status === "pending";
  const tenantName = deposit.tenant.fullName ?? "Khách thuê";
  const hasFinancialOutcome =
    deposit.refundAmount !== "0.00" || deposit.forfeitedAmount !== "0.00";
  const canQuickManage =
    canManage && (deposit.status === "held" || deposit.status === "converted");

  return (
    <li>
      <article className="group surface-panel overflow-hidden transition-colors hover:border-primary/40">
        <button
          type="button"
          onClick={onOpen}
          className="w-full px-3.5 py-3.5 text-left transition-colors outline-none hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-4"
        >
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-xl",
              isPending
                ? "bg-status-yellow-bg text-status-yellow-fg"
                : "bg-finance-deposit/10 text-finance-deposit",
            )}
            aria-hidden
          >
            <HandCoins className="size-5" strokeWidth={1.8} />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
              <div className="min-w-0">
                <p className="truncate font-mono text-sm font-semibold tracking-tight text-foreground">
                  {deposit.depositCode}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {tenantName}
                  {deposit.tenant.phone !== null && deposit.tenant.phone.trim() !== ""
                    ? ` · ${deposit.tenant.phone}`
                    : ""}
                </p>
              </div>
              <StatusBadge domain="deposit" status={deposit.status} />
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Phone className="size-3.5" strokeWidth={1.9} aria-hidden />
                {displayOrDash(deposit.tenant.phone)}
              </span>
              <span aria-hidden>·</span>
              <span>
                Phòng {deposit.room.roomNumber} · {deposit.room.house.name}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-baseline gap-1.5">
                <MoneyText
                  value={deposit.amount}
                  tone="deposit"
                  className="text-base font-semibold"
                />
                <span className="text-[11px] text-muted-foreground">
                  · {formatRelative(deposit.createdAt)}
                </span>
              </div>

              {isPending ? (
                <CountdownBadge expiresAt={deposit.expiredAt} />
              ) : hasFinancialOutcome ? (
                <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground">
                  <span>
                    Hoàn{" "}
                    <MoneyText
                      value={deposit.refundAmount}
                      tone="received"
                      className="text-[11px]"
                    />
                  </span>
                  <span aria-hidden>·</span>
                  <span>
                    Tịch thu{" "}
                    <MoneyText
                      value={deposit.forfeitedAmount}
                      tone="overdue"
                      className="text-[11px]"
                    />
                  </span>
                </span>
              ) : null}
            </div>
          </div>

          <ChevronRight
            className="mt-2 hidden size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground sm:block"
            strokeWidth={1.9}
            aria-hidden
          />
        </div>
        </button>

        <div className="flex flex-wrap items-center gap-2 border-t border-border px-3.5 py-2.5 sm:px-4">
            {canQuickManage ? (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<HandCoins className="size-3.5" strokeWidth={1.9} />}
                onClick={onOpen}
              >
                Tịch thu / hoàn cọc
              </Button>
            ) : null}
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto"
            rightIcon={<ChevronRight className="size-3.5" strokeWidth={2} />}
            onClick={onOpen}
          >
            Chi tiết
          </Button>
        </div>
      </article>
    </li>
  );
}
