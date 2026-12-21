"use client";

import {
  ArrowLeft,
  CalendarClock,
  Droplets,
  FileText,
  MapPin,
  RefreshCw,
  Wallet,
  Zap,
} from "lucide-react";
import Decimal from "decimal.js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Bill, BillDetailRow, BillUsageRow, Payment } from "@repo/types";
import { getApiErrorMessage, toApiError } from "@repo/api-client";
import { EmptyState } from "@/components/data/empty-state";
import { Money } from "@/components/data/money";
import { StatusBadge } from "@/components/data/status-badge";
import { Alert } from "@/components/feedback/alert";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { useSession } from "@/components/providers/session-provider";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import {
  QuietMessage,
  RowsSkeleton,
  SectionShell,
} from "@/components/portal/overview/ui";
import { BankTransferInfo } from "@/components/portal/lease/bank-transfer-info";
import {
  formatDate,
  formatDateTime,
  formatDecimal,
  formatMoney,
  formatMonthYear,
} from "@/lib/format";
import { methodLabel } from "./labels";
import { remainingOf } from "./money";
import { useBillDetail, useBillPayments } from "./queries";
import { PaymentSheet } from "./payment-sheet";

function DetailSkeleton() {
  return (
    <div aria-hidden className="space-y-5">
      <div className="space-y-3 pb-2">
        <div className="h-4 w-40 animate-pulse rounded bg-muted" />
        <div className="h-8 w-64 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-4">
          <div className="h-64 animate-pulse rounded-2xl border border-border bg-surface-raised" />
          <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface-raised" />
        </div>
        <div className="h-56 animate-pulse rounded-2xl border border-border bg-surface-raised" />
      </div>
    </div>
  );
}

const isPayable = (bill: Bill, userId: number | undefined): boolean =>
  userId !== undefined &&
  bill.tenantId === userId &&
  remainingOf(bill.totalAmount, bill.paidAmount).greaterThan(0) &&
  bill.status !== "paid" &&
  bill.status !== "canceled" &&
  bill.status !== "draft";

export function BillDetailPage({ billId }: { billId: number }) {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useSession();
  const query = useBillDetail(Number.isFinite(billId) ? billId : null);
  const paymentsQuery = useBillPayments(Number.isFinite(billId) ? billId : null);
  const [sheetOpen, setSheetOpen] = useState(false);

  if (query.isPending) {
    return <DetailSkeleton />;
  }

  if (query.isError) {
    const status = toApiError(query.error).status;

    if (status === 404) {
      return (
        <EmptyState
          icon={<FileText className="size-6" aria-hidden />}
          title="Không tìm thấy hóa đơn"
          description="Hóa đơn này không tồn tại, chưa được phát hành hoặc bạn không có quyền xem."
          action={
            <Button
              nativeButton={false}
              render={<Link href="/tai-khoan/hoa-don" />}
              className="gap-1.5"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Về danh sách hóa đơn
            </Button>
          }
        />
      );
    }

    return (
      <Alert variant="destructive" title="Không tải được hóa đơn">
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
    );
  }

  const { bill, details, usage } = query.data;
  const isVoidBill = bill.status === "canceled" || bill.status === "draft";
  const remaining = isVoidBill
    ? new Decimal(0)
    : remainingOf(bill.totalAmount, bill.paidAmount);
  const payable = isPayable(bill, user?.id);
  const isOccupantViewing =
    user !== null &&
    bill.tenantId !== user.id &&
    remaining.greaterThan(0) &&
    bill.status !== "canceled" &&
    bill.status !== "draft";
  const payments = paymentsQuery.data?.items ?? [];

  const handleSubmitted = (payment: Payment) => {
    setSheetOpen(false);
    void query.refetch();
    void paymentsQuery.refetch();
    toast({
      title: "Đã gửi báo thanh toán",
      description:
        "Chủ trọ sẽ kiểm tra chứng từ và xác nhận giao dịch trong thời gian sớm nhất.",
      variant: "success",
    });
    router.push(`/tai-khoan/thanh-toan/${payment.id}`);
  };

  return (
    <div className={payable ? "space-y-5 pb-24 md:pb-0" : "space-y-5"}>
      <PageHeader
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Hóa đơn", href: "/tai-khoan/hoa-don" },
              { label: bill.billCode },
            ]}
          />
        }
        title={`Hóa đơn ${bill.billCode}`}
        description={`${formatMonthYear(bill.month, bill.year)} · Phòng ${bill.roomNumber} · ${bill.houseName}`}
        actions={<StatusBadge domain="bill" status={bill.status} withDot />}
      />

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <CalendarClock className="size-4" aria-hidden />
          Hạn đóng {formatDate(bill.dueDate)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="size-4" aria-hidden />
          {bill.houseAddress}
        </span>
      </div>

      {bill.status === "overdue" && (
        <Alert variant="destructive" title="Hóa đơn đã quá hạn">
          Hóa đơn này đã quá hạn thanh toán. Vui lòng đóng tiền sớm để tránh phát
          sinh thêm phí.
        </Alert>
      )}

      {bill.status === "partial" && (
        <Alert variant="warning" title="Đã thanh toán một phần">
          Hóa đơn đã được thanh toán một phần. Số còn lại được hiển thị bên dưới để
          người thuê chính thanh toán tiếp.
        </Alert>
      )}

      {isOccupantViewing && (
        <Alert variant="info" title="Người thuê chính thanh toán hóa đơn này">
          Bạn đang xem với tư cách người ở ghép. Chỉ người thuê chính của hợp
          đồng mới có thể thanh toán hóa đơn này.
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-4">
          <BreakdownSection bill={bill} details={details} />
          {usage.length > 0 && <UsageSection usage={usage} />}
          <PaymentsSection
            payments={payments}
            loading={paymentsQuery.isPending}
            error={paymentsQuery.isError}
            errorMessage={getApiErrorMessage(
              paymentsQuery.error,
              "Không tải được lịch sử thanh toán của hóa đơn. Vui lòng thử lại.",
            )}
            onRetry={() => {
              void paymentsQuery.refetch();
            }}
          />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <SummarySection
            bill={bill}
            remaining={remaining.toFixed(2)}
            payable={payable}
            onPay={() => setSheetOpen(true)}
          />
          {payable && query.data.paymentInstruction !== null && (
            <BankTransferInfo instruction={query.data.paymentInstruction} />
          )}
        </aside>
      </div>

      {sheetOpen && (
        <PaymentSheet
          title="Thanh toán hóa đơn"
          description={`Hóa đơn ${bill.billCode} · Phòng ${bill.roomNumber}`}
          amountDue={remaining.toFixed(2)}
          transferContent={`TT ${bill.billCode}`}
          allowDirectPayment={bill.allowDirectPayment}
          billId={bill.id}
          instruction={query.data.paymentInstruction}
          onClose={() => setSheetOpen(false)}
          onSubmitted={handleSubmitted}
        />
      )}

      {payable && (
        <div className="fixed inset-x-0 bottom-16 z-header border-t border-border bg-surface-raised/95 px-4 py-3 backdrop-blur md:hidden">
          <div className="mx-auto flex max-w-md items-center justify-between gap-3">
            <div>
              <p className="text-xs text-muted-foreground">Còn nợ</p>
              <Money
                value={remaining.toFixed(2)}
                className="text-base font-bold text-status-yellow-fg"
              />
            </div>
            <Button className="h-10" onClick={() => setSheetOpen(true)}>
              Thanh toán
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function formatReading(value: string | number | null | undefined): string {
  return formatDecimal(value).replace(/,00$/, "");
}

function BreakdownSection({
  bill,
  details,
}: {
  bill: Bill;
  details: BillDetailRow[];
}) {
  return (
    <SectionShell id="bill-breakdown" title="Chi tiết">
      {details.length === 0 ? (
        <QuietMessage>Hóa đơn chưa có dòng chi tiết nào.</QuietMessage>
      ) : (
        <ul className="divide-y divide-border/60 px-4 sm:px-5">
          {details.map((detail) => (
            <li
              key={detail.id}
              className="flex items-start justify-between gap-4 py-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {detail.serviceName ?? detail.description}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <Money
                    value={detail.quantity}
                    withSymbol={false}
                    className="font-medium"
                  />
                  {detail.unit !== null ? ` ${detail.unit}` : ""} ×{" "}
                  {formatMoney(detail.unitPrice, { withSymbol: false })}
                  {detail.oldValue !== null && detail.newValue !== null && (
                    <span className="ml-1">
                      · chỉ số {formatReading(detail.oldValue)} →{" "}
                      {formatReading(detail.newValue)}
                    </span>
                  )}
                </p>
              </div>
              <Money
                value={detail.subTotal}
                className="shrink-0 text-sm font-semibold text-foreground"
              />
            </li>
          ))}
        </ul>
      )}

      <dl className="space-y-2 border-t border-border/70 bg-surface-sunken px-4 py-3.5 text-sm sm:px-5">
        <AmountRow label="Tiền phòng" value={bill.roomAmount} />
        <AmountRow label="Dịch vụ" value={bill.serviceAmount} />
        <AmountRow label="Khác" value={bill.otherAmount} />
        {bill.discountAmount !== "0.00" && (
          <AmountRow label="Giảm giá" value={bill.discountAmount} negative />
        )}
        {bill.lateFee !== "0.00" && (
          <AmountRow label="Phạt trễ" value={bill.lateFee} />
        )}
        <div className="mt-2 flex items-center justify-between gap-3 border-t border-border/70 pt-2.5">
          <dt className="font-semibold text-foreground">Tổng phải trả</dt>
          <dd className="text-base font-extrabold tabular-nums text-foreground">
            <Money value={bill.totalAmount} />
          </dd>
        </div>
      </dl>
    </SectionShell>
  );
}

function UsageSection({ usage }: { usage: BillUsageRow[] }) {
  return (
    <SectionShell id="bill-usage" title="Chỉ số điện nước">
      <ul className="divide-y divide-border/60 px-4 sm:px-5">
        {usage.map((row) => (
          <li
            key={row.id}
            className="flex items-start justify-between gap-4 py-3"
          >
            <div className="flex min-w-0 items-start gap-2.5">
              <span className="mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
                {row.unit.toLowerCase().includes("m") ? (
                  <Droplets className="size-4" aria-hidden />
                ) : (
                  <Zap className="size-4" aria-hidden />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium text-foreground">
                  {row.serviceName}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Cũ {formatReading(row.oldValue)} → mới{" "}
                  {formatReading(row.newValue)}
                  {row.isMeterReset ? " (thay đồng hồ)" : ""}
                </p>
              </div>
            </div>
            <p className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
              {formatReading(row.usageValue)} {row.unit}
            </p>
          </li>
        ))}
      </ul>
    </SectionShell>
  );
}

function PaymentsSection({
  payments,
  loading,
  error,
  errorMessage,
  onRetry,
}: {
  payments: Payment[];
  loading: boolean;
  error: boolean;
  errorMessage: string;
  onRetry: () => void;
}) {
  return (
    <SectionShell id="bill-payments" title="Thanh toán đã ghi nhận">
      {loading ? (
        <RowsSkeleton rows={2} />
      ) : error ? (
        <div className="px-4 py-4 text-sm text-muted-foreground sm:px-5">
          <p>{errorMessage}</p>
          <Button variant="outline" size="sm" className="mt-3" onClick={onRetry}>
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </div>
      ) : payments.length === 0 ? (
        <QuietMessage icon={<Wallet className="size-4" aria-hidden />}>
          Chưa có thanh toán nào được ghi nhận cho hóa đơn này.
        </QuietMessage>
      ) : (
        <ul className="divide-y divide-border/60">
          {payments.map((payment) => (
            <li key={payment.id}>
              <Link
                href={`/tai-khoan/thanh-toan/${payment.id}`}
                className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    <Money value={payment.amount} />
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {methodLabel(payment.method)}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatDateTime(payment.paidAt ?? payment.createdAt)} ·{" "}
                    {payment.paymentCode}
                  </p>
                </div>
                <StatusBadge domain="payment" status={payment.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </SectionShell>
  );
}

function SummarySection({
  bill,
  remaining,
  payable,
  onPay,
}: {
  bill: Bill;
  remaining: string;
  payable: boolean;
  onPay: () => void;
}) {
  return (
    <section
      aria-labelledby="bill-summary-title"
      className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card"
    >
      <div className="border-b border-border/70 px-4 py-3.5">
        <h2 id="bill-summary-title" className="text-h3 font-bold text-foreground">
          Tổng kết
        </h2>
      </div>
      <div className="space-y-2.5 px-4 py-4">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Tổng phải trả</span>
          <Money value={bill.totalAmount} className="font-semibold text-foreground" />
        </div>
        {bill.lateFee !== "0.00" && (
          <p className="text-xs text-muted-foreground">
            Đã bao gồm phí trễ hạn {formatMoney(bill.lateFee)}. Nếu có thắc mắc, hãy liên hệ chủ trọ trước khi thanh toán.
          </p>
        )}
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">Đã trả</span>
          <Money
            value={bill.paidAmount}
            className="font-semibold text-status-green-fg"
          />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-border/70 pt-2.5">
          <span className="text-sm font-medium text-foreground">Còn nợ</span>
          <Money
            value={remaining}
            className={
              remaining === "0.00" || remaining === "0"
                ? "text-lg font-extrabold text-status-green-fg"
                : "text-lg font-extrabold text-status-yellow-fg"
            }
          />
        </div>

        {payable && (
          <Button className="mt-1 h-11 w-full" onClick={onPay}>
            Thanh toán còn nợ
          </Button>
        )}

        <p className="pt-1 text-xs text-muted-foreground">
          Số tiền hiển thị do chủ trọ phát hành. Nếu có thắc mắc, hãy liên hệ chủ
          trọ trước khi thanh toán.
        </p>
      </div>
    </section>
  );
}

function AmountRow({
  label,
  value,
  negative = false,
}: {
  label: string;
  value: string;
  negative?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="tabular-nums text-foreground">
        {negative ? "−" : ""}
        <Money value={value} />
      </dd>
    </div>
  );
}
