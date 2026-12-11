"use client";

import Decimal from "decimal.js";
import { FileText, Info, RefreshCw } from "lucide-react";
import Link from "next/link";
import type { Settlement } from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { StatusBadge } from "@/components/data/status-badge";
import { Alert } from "@/components/feedback/alert";
import { Button } from "@/components/ui/button";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useContractSettlement } from "./queries";

interface SettlementCardProps {
  contractId: number | null;
}

const toDecimal = (value: string): Decimal | null => {
  try {
    const amount = new Decimal(value);

    return amount.isFinite() ? amount : null;
  } catch {
    return null;
  }
};

function AmountRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums text-foreground">
        {formatMoney(value)}
      </dd>
    </div>
  );
}

export function SettlementCard({ contractId }: SettlementCardProps) {
  const query = useContractSettlement(contractId);
  const settlement = query.data ?? null;

  return (
    <section
      aria-labelledby="settlement-title"
      className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3.5 sm:px-5">
        <h2
          id="settlement-title"
          className="text-h3 font-bold text-foreground"
        >
          Quyết toán
        </h2>
        {settlement !== null && (
          <StatusBadge domain="settlement" status={settlement.status} />
        )}
      </div>

      <div className="px-4 py-4 sm:px-5">
        {query.isPending ? (
          <div aria-hidden className="space-y-3">
            {[0, 1, 2, 3].map((row) => (
              <div key={row} className="flex items-center justify-between gap-4">
                <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                <div className="h-3 w-20 animate-pulse rounded bg-muted" />
              </div>
            ))}
            <div className="h-12 animate-pulse rounded-xl bg-muted" />
          </div>
        ) : query.isError ? (
          <Alert variant="destructive" title="Không tải được quyết toán">
            <p>{getApiErrorMessage(query.error)}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => {
                void query.refetch();
              }}
            >
              <RefreshCw className="size-3.5" aria-hidden />
              Thử lại
            </Button>
          </Alert>
        ) : settlement === null ? (
          <div className="rounded-xl border border-dashed border-border bg-surface px-4 py-6 text-center">
            <Info
              className="mx-auto size-5 text-muted-foreground"
              aria-hidden
            />
            <p className="mt-2 text-sm font-semibold text-foreground">
              Chưa có quyết toán
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Quyết toán sẽ được lập khi bạn trả phòng và được chủ nhà xác nhận.
            </p>
          </div>
        ) : (
          <SettlementDetails settlement={settlement} />
        )}
      </div>
    </section>
  );
}

function SettlementDetails({ settlement }: { settlement: Settlement }) {
  const amountDue = toDecimal(settlement.amountDue);
  const refundAmount = toDecimal(settlement.refundAmount);
  const owes = amountDue !== null && amountDue.greaterThan(0);
  const even = !owes && (refundAmount === null || refundAmount.isZero());

  return (
    <div className="space-y-3">
      <dl className="divide-y divide-border/60">
        <AmountRow label="Tiền cọc đang giữ" value={settlement.depositHeld} />
        <AmountRow
          label="Trừ hư hỏng"
          value={settlement.damageDeduction}
        />
        <AmountRow
          label="Trừ nợ hóa đơn"
          value={settlement.unpaidDeduction}
        />
        <AmountRow label="Trừ khác" value={settlement.otherDeduction} />
      </dl>

      {even ? (
        <div className="rounded-xl bg-muted px-3 py-3 text-center text-sm font-semibold text-muted-foreground">
          Không còn chênh lệch
        </div>
      ) : (
        <div
          className={cn(
            "flex items-baseline justify-between gap-3 rounded-xl px-3 py-3",
            owes ? "bg-status-red-bg" : "bg-status-green-bg",
          )}
        >
          <span
            className={cn(
              "text-sm font-semibold",
              owes ? "text-status-red-fg" : "text-status-green-fg",
            )}
          >
            {owes ? "Còn phải trả" : "Hoàn lại"}
          </span>
          <span
            className={cn(
              "text-h3 font-extrabold tabular-nums",
              owes ? "text-status-red-fg" : "text-status-green-fg",
            )}
          >
            {formatMoney(owes ? settlement.amountDue : settlement.refundAmount)}
          </span>
        </div>
      )}

      {owes && settlement.debtDueDate !== null && (
        <p className="text-xs text-muted-foreground">
          Hạn thanh toán:{" "}
          <span className="font-semibold text-foreground">
            {formatDate(settlement.debtDueDate)}
          </span>
        </p>
      )}

      {settlement.note !== null && settlement.note.trim() !== "" && (
        <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
          {settlement.note}
        </p>
      )}

      {settlement.settledAt !== null && (
        <p className="text-xs text-muted-foreground">
          Cập nhật: {formatDate(settlement.settledAt)}
        </p>
      )}

      {owes && settlement.finalBillId !== null && (
        <Button
          nativeButton={false}
          variant="outline"
          size="sm"
          className="w-full"
          render={
            <Link href={`/tai-khoan/hoa-don/${settlement.finalBillId}`} />
          }
        >
          <FileText className="size-3.5" aria-hidden />
          Xem hóa đơn cuối
        </Button>
      )}
    </div>
  );
}
