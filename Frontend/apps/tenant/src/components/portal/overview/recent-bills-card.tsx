"use client";

import { ArrowRight, ReceiptText } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/data/status-badge";
import { formatMoney, formatMonthYear } from "@/lib/format";
import { useMyBills } from "./queries";
import { BlockError, QuietMessage, RowsSkeleton, SectionShell } from "./ui";

const seeAllClass =
  "inline-flex items-center gap-1 rounded-sm text-xs font-semibold text-primary transition-colors hover:text-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function RecentBillsCard() {
  const bills = useMyBills();
  const items = (bills.data ?? []).slice(0, 3);

  return (
    <SectionShell
      id="recent-bills"
      title="Hóa đơn gần đây"
      action={
        <Link href="/tai-khoan/hoa-don" className={seeAllClass}>
          Xem tất cả
          <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      }
    >
      {bills.isLoading ? (
        <RowsSkeleton rows={3} />
      ) : bills.isError ? (
        <BlockError
          message="Không tải được hóa đơn."
          onRetry={() => void bills.refetch()}
        />
      ) : items.length === 0 ? (
        <QuietMessage icon={<ReceiptText className="size-4" aria-hidden />}>
          Chưa có hóa đơn nào.
        </QuietMessage>
      ) : (
        <ul className="divide-y divide-border/60">
          {items.map((bill) => (
            <li key={bill.id}>
              <Link
                href={`/tai-khoan/hoa-don/${bill.id}`}
                className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    {formatMonthYear(bill.month, bill.year)}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <StatusBadge domain="bill" status={bill.status} withDot />
                    {bill.roomNumber !== "" && (
                      <span className="text-xs text-muted-foreground">
                        Phòng {bill.roomNumber}
                      </span>
                    )}
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold tabular-nums text-foreground">
                    {formatMoney(bill.totalAmount)}
                  </p>
                  <span className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-primary">
                    Xem
                    <ArrowRight className="size-3" aria-hidden />
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}
