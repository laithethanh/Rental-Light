import type { Bill } from "@repo/types";
import { formatDateTime } from "@repo/formatters";
import { Button } from "@repo/ui";
import { Banknote, ChevronRight, ReceiptText } from "lucide-react";
import { useState } from "react";
import { useBillPayments } from "../../hooks/use-bills";
import { billRemaining } from "../../lib/billing";
import { getErrorMessage } from "../../lib/errors";
import { compareMoney } from "../../lib/money";
import { PAYMENT_METHOD_LABEL } from "../../lib/payments";
import { MoneyText } from "../ui/money-text";
import { CashPaymentDialog } from "./cash-payment-dialog";
import { PaymentDetailDrawer } from "./payment-detail-drawer";
import { PaymentStatusBadge } from "./payment-badges";

export interface BillPaymentHistoryProps {
  bill: Bill;
  houseId: number;
  canCollectCash: boolean;
}

const COLLECTIBLE_STATUSES = new Set(["unpaid", "partial", "overdue"]);

export function BillPaymentHistory({
  bill,
  houseId,
  canCollectCash,
}: BillPaymentHistoryProps) {
  const paymentsQuery = useBillPayments(bill.id, true);
  const [drawerPaymentId, setDrawerPaymentId] = useState<number | null>(null);
  const [cashOpen, setCashOpen] = useState(false);

  const payments = paymentsQuery.data?.items ?? [];
  const remaining = billRemaining(bill.totalAmount, bill.paidAmount);
  const canCollect =
    canCollectCash &&
    COLLECTIBLE_STATUSES.has(bill.status) &&
    compareMoney(remaining, 0) > 0;

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-foreground">
          Thanh toán của hóa đơn
        </h2>
        {canCollect ? (
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Banknote />}
            onClick={() => setCashOpen(true)}
          >
            Thu tiền mặt
          </Button>
        ) : null}
      </div>

      {paymentsQuery.isLoading ? (
        <p className="text-sm text-muted-foreground">Đang tải thanh toán...</p>
      ) : paymentsQuery.isError ? (
        <p className="text-sm text-destructive">
          {getErrorMessage(
            paymentsQuery.error,
            "Không tải được danh sách thanh toán của hóa đơn. Vui lòng kiểm tra kết nối và thử lại.",
          )}
        </p>
      ) : payments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-4 text-sm text-muted-foreground">
          Chưa có giao dịch thanh toán nào cho hóa đơn này.
        </p>
      ) : (
        <ul className="space-y-2">
          {payments.map((payment) => (
            <li key={payment.id}>
              <button
                type="button"
                onClick={() => setDrawerPaymentId(payment.id)}
                className="surface-panel flex w-full flex-wrap items-center justify-between gap-2 p-3 text-left transition-colors outline-none hover:border-primary/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                    <ReceiptText className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {payment.paymentCode}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {PAYMENT_METHOD_LABEL[payment.method]}
                      {payment.createdAt.trim() !== ""
                        ? ` · ${formatDateTime(payment.createdAt)}`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <MoneyText
                    value={payment.amount}
                    className="text-sm font-semibold"
                  />
                  <PaymentStatusBadge status={payment.status} />
                  <ChevronRight
                    className="size-4 text-muted-foreground"
                    aria-hidden
                  />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}

      <PaymentDetailDrawer
        open={drawerPaymentId !== null}
        onOpenChange={(next) => {
          if (!next) setDrawerPaymentId(null);
        }}
        paymentId={drawerPaymentId}
        houseId={houseId}
      />

      <CashPaymentDialog
        open={cashOpen}
        onOpenChange={setCashOpen}
        houseId={houseId}
        bill={{
          id: bill.id,
          billCode: bill.billCode,
          remaining,
          roomNumber: bill.roomNumber,
          tenantName: bill.tenantFullName,
        }}
        onSuccess={(payment) => setDrawerPaymentId(payment.id)}
      />
    </section>
  );
}
