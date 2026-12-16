import type { BillStatus, PaymentAllocation } from "@repo/types";
import { formatDate, formatMoney } from "@repo/formatters";
import { StatusBadge } from "@repo/ui";
import { Link } from "react-router-dom";
import { MoneyText } from "../ui/money-text";

export interface PaymentAllocationTableProps {
  allocations: readonly PaymentAllocation[];
  houseId: number | null;
}

export function PaymentAllocationTable({
  allocations,
  houseId,
}: PaymentAllocationTableProps) {
  if (allocations.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border px-4 py-4 text-sm text-muted-foreground">
        Giao dịch không phân bổ vào hóa đơn nào.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[34rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/40 text-left text-xs text-muted-foreground">
            <th className="px-3 py-2 font-medium">Hóa đơn</th>
            <th className="px-3 py-2 font-medium">Kỳ</th>
            <th className="px-3 py-2 font-medium">Trạng thái</th>
            <th className="px-3 py-2 text-right font-medium">Phân bổ</th>
            <th className="px-3 py-2 text-right font-medium">Đã thu / tổng</th>
          </tr>
        </thead>
        <tbody>
          {allocations.map((allocation, index) => {
            const billHref =
              houseId === null
                ? null
                : `/houses/${houseId}/bills/${allocation.billId}`;

            return (
              <tr
                key={`${allocation.billId}-${index}`}
                className="border-b border-border/60 last:border-0"
              >
                <td className="px-3 py-2">
                  {billHref === null ? (
                    <span className="font-medium text-foreground">
                      {allocation.billCode}
                    </span>
                  ) : (
                    <Link
                      to={billHref}
                      className="font-medium text-primary hover:underline"
                    >
                      {allocation.billCode}
                    </Link>
                  )}
                </td>
                <td className="px-3 py-2 text-xs text-muted-foreground">
                  {allocation.periodStart !== undefined &&
                  allocation.periodEnd !== undefined
                    ? `${formatDate(allocation.periodStart)} - ${formatDate(allocation.periodEnd)}`
                    : "—"}
                </td>
                <td className="px-3 py-2">
                  {allocation.billStatus !== undefined ? (
                    <StatusBadge
                      domain="bill"
                      status={allocation.billStatus as BillStatus}
                    />
                  ) : (
                    "—"
                  )}
                </td>
                <td className="px-3 py-2 text-right">
                  <MoneyText
                    value={allocation.amount}
                    tone="received"
                    className="text-sm font-semibold"
                  />
                </td>
                <td className="px-3 py-2 text-right text-xs text-muted-foreground">
                  {allocation.billPaidAmount !== undefined &&
                  allocation.billTotalAmount !== undefined
                    ? `${formatMoney(allocation.billPaidAmount)} / ${formatMoney(allocation.billTotalAmount)}`
                    : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
