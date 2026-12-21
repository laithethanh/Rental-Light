import type { HouseReceivableItem } from "@repo/types";
import { formatMoney } from "@repo/formatters";
import { Button } from "@repo/ui";
import { Banknote, FileText, TriangleAlert } from "lucide-react";
import { Link } from "react-router-dom";
import { compareMoney } from "../../lib/money";
import { MoneyText } from "../ui/money-text";

export interface ReceivableCardProps {
  item: HouseReceivableItem;
  houseId: number;
  canCollectCash: boolean;
  onCollectCash?: (item: HouseReceivableItem) => void;
}

export function ReceivableCard({
  item,
  houseId,
  canCollectCash,
  onCollectCash,
}: ReceivableCardProps) {
  return (
    <article className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {item.tenant.fullName}
            </h3>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              Phòng {item.roomNumber}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Hợp đồng {item.contractCode}
            {item.tenant.phone !== null ? ` · ${item.tenant.phone}` : ""}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <MoneyText
            value={item.totalDue}
            tone={compareMoney(item.overdueDue, 0) > 0 ? "overdue" : "outstanding"}
            className="block text-base font-semibold"
          />
          <span className="mt-0.5 block text-[11px] text-muted-foreground">
            {item.billCount} hóa đơn
          </span>
        </div>
      </div>

      {compareMoney(item.overdueDue, 0) > 0 ? (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-finance-overdue/25 bg-finance-overdue/5 px-3 py-2 text-xs text-finance-overdue">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Quá hạn{" "}
            <span className="font-semibold">{formatMoney(item.overdueDue)}</span>
            {item.overdueDays > 0 ? ` · ${item.overdueDays} ngày` : ""}
          </span>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        <Link
          to={`/houses/${houseId}/bills?contractId=${item.contractId}&contractCode=${encodeURIComponent(item.contractCode)}`}
          className="inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none"
        >
          <FileText className="size-4" strokeWidth={1.9} aria-hidden />
          Xem hóa đơn
        </Link>
        {canCollectCash && onCollectCash !== undefined ? (
          <Button
            size="sm"
            leftIcon={<Banknote />}
            onClick={() => onCollectCash(item)}
          >
            Thu tiền mặt
          </Button>
        ) : null}
      </div>
    </article>
  );
}
