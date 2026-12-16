import type { SubscriptionInvoice } from "@repo/types";
import { formatDate, formatDateTime, formatMoney } from "@repo/formatters";
import { cn } from "../../lib/cn";
import { formatCount } from "../../lib/format";
import {
  formatSubscriptionPeriod,
  formatVatPercent,
  isUnpaidInvoice,
} from "../../lib/subscription";
import { MoneyText, type MoneyTone } from "../ui/money-text";
import { InvoiceStatusBadge } from "./invoice-status-badge";
import { PayInvoiceButton } from "./pay-invoice-button";

const CARD_STYLE: Record<SubscriptionInvoice["status"], string> = {
  overdue: "border-status-red-fg/35 bg-status-red-bg/25",
  pending: "border-status-yellow-fg/30 bg-status-yellow-bg/20",
  paid: "border-border bg-card",
  canceled: "border-border bg-muted/30",
};

const TOTAL_TONE: Record<SubscriptionInvoice["status"], MoneyTone> = {
  overdue: "overdue",
  pending: "outstanding",
  paid: "received",
  canceled: "neutral",
};

const DUE_TEXT_STYLE: Record<SubscriptionInvoice["status"], string> = {
  overdue: "text-status-red-fg",
  pending: "text-status-yellow-fg",
  paid: "text-muted-foreground",
  canceled: "text-muted-foreground",
};

export interface InvoiceCardProps {
  invoice: SubscriptionInvoice;
  houseId: number;
}

export function InvoiceCard({ invoice, houseId }: InvoiceCardProps) {
  const unpaid = isUnpaidInvoice(invoice);
  const periodLabel = formatSubscriptionPeriod(
    invoice.periodStart,
    invoice.periodEnd,
  );

  return (
    <article
      aria-label={`Hóa đơn kỳ ${periodLabel}`}
      className={cn(
        "rounded-2xl border p-4 transition-colors",
        CARD_STYLE[invoice.status],
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Kỳ thanh toán
          </p>
          <p className="mt-0.5 text-sm font-semibold text-foreground">
            {periodLabel}
          </p>
        </div>
        <InvoiceStatusBadge status={invoice.status} />
      </div>

      <dl className="mt-3 space-y-2 text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Số phòng × đơn giá</dt>
          <dd className="text-right font-medium text-foreground">
            {formatCount(invoice.roomCount)} phòng ×{" "}
            {formatMoney(invoice.pricePerRoom, { unit: "phòng" })}
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">Thành tiền (trước VAT)</dt>
          <dd>
            <MoneyText value={invoice.amount} tone="default" />
          </dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <dt className="text-muted-foreground">
            VAT ({formatVatPercent(invoice.vatPercent)})
          </dt>
          <dd>
            <MoneyText value={invoice.vatAmount} tone="neutral" />
          </dd>
        </div>
      </dl>

      <div className="mt-3 flex flex-col gap-2 border-t border-border/80 pt-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            Tổng thanh toán
          </p>
          <MoneyText
            value={invoice.totalAmount}
            tone={TOTAL_TONE[invoice.status]}
            className="mt-0.5 text-lg font-semibold"
          />
        </div>

        <div className="sm:text-right">
          <p className="text-[11px] text-muted-foreground">Hạn thanh toán</p>
          <p
            className={cn(
              "mt-0.5 text-sm font-semibold",
              DUE_TEXT_STYLE[invoice.status],
            )}
          >
            {formatDate(invoice.dueDate)}
          </p>
          {invoice.paidAt !== null ? (
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Đã thanh toán {formatDateTime(invoice.paidAt)}
            </p>
          ) : null}
        </div>
      </div>

      {unpaid ? (
        <div className="mt-3">
          <PayInvoiceButton
            invoice={invoice}
            houseId={houseId}
            fullWidth
          />
        </div>
      ) : null}
    </article>
  );
}
