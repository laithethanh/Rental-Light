import { formatDate, formatDateTime, formatMoney } from "@repo/formatters";
import { Button, ConfirmDialog, EmptyState, StatusBadge } from "@repo/ui";
import {
  Ban,
  CheckCircle2,
  Clock,
  FileText,
  Pencil,
  Printer,
  ReceiptText,
  Send,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { BillEditDialog } from "../components/billing/bill-edit-dialog";
import { BillItemsTable } from "../components/billing/bill-items-table";
import { CancelBillDialog } from "../components/billing/cancel-bill-dialog";
import { PrintBillLayout } from "../components/billing/print-bill-layout";
import { BillPaymentHistory } from "../components/payments/bill-payment-history";
import { MetricCard } from "../components/ui/metric-card";
import { MoneyText } from "../components/ui/money-text";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { useBillActions, useBillDetail } from "../hooks/use-bills";
import { usePermissions } from "@repo/ui/vite";
import {
  BILL_TONE,
  BILL_TYPE_LABEL,
  billRemaining,
  summarizeBillDetails,
} from "../lib/billing";
import { PERMISSION_CODES } from "@repo/types";
import { cn } from "../lib/cn";

export function BillDetailPage() {
  const params = useParams();
  const billId = Number(params.billId);
  const validBillId = Number.isInteger(billId) && billId > 0;

  const permissions = usePermissions();
  const detailQuery = useBillDetail(validBillId ? billId : null);

  const routeHouseId = Number(params.houseId);
  const routeHouseValid = Number.isInteger(routeHouseId) && routeHouseId > 0;

  const bill = detailQuery.data?.bill;
  const houseId = routeHouseValid ? routeHouseId : (bill?.houseId ?? null);

  const canViewPayments = permissions.has(PERMISSION_CODES.PAYMENT_VIEW);
  const canConfirmPayment = permissions.has(PERMISSION_CODES.PAYMENT_CONFIRM);

  const [issueOpen, setIssueOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const actions = useBillActions(houseId);

  const [searchParams, setSearchParams] = useSearchParams();
  const printRequested = searchParams.get("print") === "1";
  const printedRef = useRef(false);

  useEffect(() => {
    if (!printRequested || bill === undefined || printedRef.current) return;
    printedRef.current = true;
    setSearchParams({}, { replace: true });
    if (bill.status !== "canceled") {
      requestAnimationFrame(() => window.print());
    }
  }, [bill, printRequested, setSearchParams]);

  const remaining = useMemo(
    () =>
      bill === undefined ? "0.00" : billRemaining(bill.totalAmount, bill.paidAmount),
    [bill],
  );
  const isCanceled = bill?.status === "canceled";

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.BILL_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Hóa đơn"
          breadcrumbs={[
            { label: "Nhà trọ", to: "/houses" },
            { label: "Hóa đơn", to: "/bills" },
            { label: "Chi tiết" },
          ]}
        />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền xem hóa đơn."
        />
      </div>
    );
  }

  if (!validBillId) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Hóa đơn"
          breadcrumbs={[
            { label: "Nhà trọ", to: "/houses" },
            { label: "Hóa đơn", to: "/bills" },
            { label: "Không tìm thấy" },
          ]}
        />
        <EmptyState
          icon={<ReceiptText className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không tìm thấy hóa đơn"
          description="Đường dẫn không hợp lệ."
        />
      </div>
    );
  }

  if (detailQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (detailQuery.isError || detailQuery.data === undefined) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Hóa đơn"
          breadcrumbs={[
            { label: "Nhà trọ", to: "/houses" },
            { label: "Hóa đơn", to: "/bills" },
            { label: "Chi tiết" },
          ]}
        />
        <ErrorBlock
          error={detailQuery.error}
          title="Không tải được hóa đơn"
          onRetry={() => void detailQuery.refetch()}
          retrying={detailQuery.isFetching}
        />
      </div>
    );
  }

  const detail = detailQuery.data;
  const currentBill = detail.bill;
  const summary = summarizeBillDetails(detail.details) ?? {
    roomAmount: currentBill.roomAmount,
    serviceAmount: currentBill.serviceAmount,
    otherAmount: currentBill.otherAmount,
    discountAmount: currentBill.discountAmount,
    lateFee: currentBill.lateFee,
    totalAmount: currentBill.totalAmount,
  };
  const canManage = permissions.has(PERMISSION_CODES.BILL_MANAGE);
  const canEdit = canManage && currentBill.status === "draft";
  const canIssue = canManage && currentBill.status === "draft";
  const canCancel =
    canManage &&
    (currentBill.status === "draft" || currentBill.status === "unpaid");

  const typeLabel =
    BILL_TYPE_LABEL[currentBill.billType as keyof typeof BILL_TYPE_LABEL] ??
    "Hóa đơn";

  return (
    <>
      <div className="space-y-5 print:hidden">
        <PageHeader
          breadcrumbs={[
            { label: "Nhà trọ", to: "/houses" },
            {
              label: currentBill.houseName,
              to: `/houses/${currentBill.houseId}`,
            },
            {
              label: "Hóa đơn",
              to: `/houses/${currentBill.houseId}/bills`,
            },
            { label: currentBill.billCode },
          ]}
          title={
            <span className="flex flex-wrap items-center gap-2">
              <span>
                {typeLabel} · Tháng {currentBill.month}/{currentBill.year} · Phòng{" "}
                {currentBill.roomNumber}
              </span>
              <StatusBadge domain="bill" status={currentBill.status} />
            </span>
          }
          description={
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>{currentBill.billCode}</span>
              <span aria-hidden>·</span>
              <Link
                to={`/houses/${currentBill.houseId}/contracts/${currentBill.contractId}`}
                className="font-medium text-primary hover:underline"
              >
                {currentBill.contractCode}
              </Link>
              <span aria-hidden>·</span>
              <span>
                {currentBill.tenantFullName}
                {currentBill.tenantPhone !== null
                  ? ` · ${currentBill.tenantPhone}`
                  : ""}
              </span>
            </span>
          }
          actions={
            <>
              {!isCanceled ? (
                <Button
                  variant="outline"
                  leftIcon={<Printer className="size-4" strokeWidth={1.9} aria-hidden />}
                  onClick={() => window.print()}
                >
                  In hóa đơn
                </Button>
              ) : null}
              {canEdit ? (
                <Button
                  variant="outline"
                  leftIcon={<Pencil className="size-4" strokeWidth={1.9} aria-hidden />}
                  onClick={() => setEditOpen(true)}
                >
                  Sửa
                </Button>
              ) : null}
              {canIssue ? (
                <Button
                  leftIcon={<Send className="size-4" strokeWidth={1.9} aria-hidden />}
                  onClick={() => setIssueOpen(true)}
                >
                  Phát hành
                </Button>
              ) : null}
              {canCancel ? (
                <Button
                  variant="outline"
                  leftIcon={<Ban className="size-4" strokeWidth={1.9} aria-hidden />}
                  onClick={() => setCancelOpen(true)}
                >
                  Hủy
                </Button>
              ) : null}
            </>
          }
        />

        <div className="grid gap-3 sm:grid-cols-3">
          <MetricCard
            label="Tổng hóa đơn"
            value={<MoneyText value={currentBill.totalAmount} />}
            icon={<Wallet className="size-4" strokeWidth={1.9} aria-hidden />}
            accent="primary"
            hint={`${typeLabel} · ${formatDate(currentBill.periodStart)} - ${formatDate(currentBill.periodEnd)}`}
          />
          <MetricCard
            label="Đã thu"
            value={
              <MoneyText
                value={currentBill.paidAmount}
                tone={BILL_TONE.paid}
              />
            }
            icon={<CheckCircle2 className="size-4" strokeWidth={1.9} aria-hidden />}
            accent="received"
            hint={
              currentBill.paidAt === null
                ? "Chưa ghi nhận thanh toán"
                : `Thanh toán lúc ${formatDateTime(currentBill.paidAt)}`
            }
          />
          <MetricCard
            label="Còn lại"
            value={
              isCanceled ? (
                <span className="text-muted-foreground">—</span>
              ) : (
                <MoneyText
                  value={remaining}
                  tone={
                    currentBill.status === "overdue"
                      ? "overdue"
                      : "outstanding"
                  }
                />
              )
            }
            icon={<Clock className="size-4" strokeWidth={1.9} aria-hidden />}
            accent={
              isCanceled
                ? "neutral"
                : currentBill.status === "overdue"
                  ? "overdue"
                  : "outstanding"
            }
            hint={
              isCanceled
                ? "Hóa đơn đã hủy, không còn khoản phải thu."
                : `Hạn thanh toán ${formatDate(currentBill.dueDate)}`
            }
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="space-y-4">
            <section className="space-y-2">
              <h2 className="text-sm font-semibold text-foreground">
                Hạng mục hóa đơn
              </h2>
              {detail.details.length === 0 ? (
                <EmptyState
                  compact
                  icon={<FileText className="size-4" strokeWidth={1.8} aria-hidden />}
                  title="Hóa đơn chưa có hạng mục"
                />
              ) : (
                <BillItemsTable items={detail.details} usage={detail.usage} />
              )}
            </section>

            <section className="surface-panel p-4">
              <h2 className="text-sm font-semibold text-foreground">
                Tổng hợp tiền
              </h2>
              <dl className="mt-3 space-y-1.5 text-sm">
                {[
                  ["Tiền phòng", summary.roomAmount],
                  ["Dịch vụ", summary.serviceAmount],
                  ["Khác", summary.otherAmount],
                  ["Giảm trừ", summary.discountAmount],
                  ["Phạt chậm", summary.lateFee],
                ].map(([label, value]) => (
                  <div
                    key={label}
                    className="flex items-center justify-between gap-4"
                  >
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="tabular-nums text-foreground">
                      {label === "Giảm trừ" ? "−" : ""}
                      {formatMoney(value)}
                    </dd>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-4 border-t border-border pt-2 text-base font-semibold">
                  <dt>Tổng cộng</dt>
                  <dd>
                    <MoneyText
                      value={summary.totalAmount}
                      tone={BILL_TONE[currentBill.status]}
                    />
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-muted-foreground">Đã thanh toán</dt>
                  <dd className="tabular-nums">
                    {formatMoney(currentBill.paidAmount)}
                  </dd>
                </div>
                {isCanceled ? null : (
                  <div className="flex items-center justify-between gap-4 font-semibold">
                    <dt>Còn lại</dt>
                    <dd className="tabular-nums">{formatMoney(remaining)}</dd>
                  </div>
                )}
              </dl>
            </section>

            {canViewPayments ? (
              <BillPaymentHistory
                bill={currentBill}
                houseId={currentBill.houseId}
                canCollectCash={canConfirmPayment}
              />
            ) : null}
          </div>

          <aside className="space-y-4">
            <section className="surface-panel p-4">
              <h2 className="text-sm font-semibold text-foreground">
                Thông tin hóa đơn
              </h2>
              <dl className="mt-3 space-y-2 text-sm">
                <InfoRow label="Mã hóa đơn">
                  <span className="font-medium">{currentBill.billCode}</span>
                </InfoRow>
                <InfoRow label="Loại">
                  <span>{typeLabel}</span>
                </InfoRow>
                <InfoRow label="Kỳ">
                  <span>
                    {formatDate(currentBill.periodStart)} -{" "}
                    {formatDate(currentBill.periodEnd)}
                  </span>
                </InfoRow>
                <InfoRow label="Hạn thanh toán">
                  <span
                    className={cn(
                      currentBill.status === "overdue"
                        ? "font-medium text-finance-overdue"
                        : undefined,
                    )}
                  >
                    {formatDate(currentBill.dueDate)}
                  </span>
                </InfoRow>
                <InfoRow label="Phát hành">
                  <span>
                    {currentBill.issuedAt === null
                      ? "Chưa phát hành"
                      : formatDateTime(currentBill.issuedAt)}
                  </span>
                </InfoRow>
                <InfoRow label="Phòng">
                  <Link
                    to={`/houses/${currentBill.houseId}/rooms`}
                    className="font-medium text-primary hover:underline"
                  >
                    {currentBill.roomNumber}
                  </Link>
                </InfoRow>
                <InfoRow label="Khách thuê">
                  <span>
                    {currentBill.tenantFullName}
                    {currentBill.tenantPhone !== null
                      ? ` · ${currentBill.tenantPhone}`
                      : ""}
                  </span>
                </InfoRow>
              </dl>
              {currentBill.note !== null && currentBill.note.trim() !== "" ? (
                <div className="mt-3 border-t border-border pt-3">
                  <p className="text-xs font-medium text-muted-foreground">
                    Ghi chú
                  </p>
                  <p className="mt-1 text-sm whitespace-pre-line text-foreground">
                    {currentBill.note}
                  </p>
                </div>
              ) : null}
            </section>

            {detail.paymentInstruction !== null ? (
              <section className="surface-panel p-4">
                <h2 className="text-sm font-semibold text-foreground">
                  Thông tin nhận tiền
                </h2>
                <dl className="mt-3 space-y-1.5 text-xs">
                  <InfoRow label="Ngân hàng">
                    {detail.paymentInstruction.bankName}
                  </InfoRow>
                  <InfoRow label="Số tài khoản">
                    {detail.paymentInstruction.accountNumber}
                  </InfoRow>
                  <InfoRow label="Chủ tài khoản">
                    {detail.paymentInstruction.accountHolder}
                  </InfoRow>
                  <InfoRow label="Nội dung">
                    {detail.paymentInstruction.transferContent}
                  </InfoRow>
                </dl>
              </section>
            ) : null}
          </aside>
        </div>
      </div>

      <PrintBillLayout detail={detail} />

      {canEdit ? (
        <BillEditDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          bill={currentBill}
          houseId={currentBill.houseId}
        />
      ) : null}

      {canCancel ? (
        <CancelBillDialog
          open={cancelOpen}
          onOpenChange={setCancelOpen}
          bill={currentBill}
          houseId={currentBill.houseId}
        />
      ) : null}

      <ConfirmDialog
        open={issueOpen}
        onOpenChange={setIssueOpen}
        title="Phát hành hóa đơn?"
        description="Hóa đơn chuyển sang trạng thái chưa thanh toán và được gửi tới người thuê. Sau khi phát hành không thể sửa các khoản tiền."
        confirmLabel="Phát hành"
        loading={actions.issueBill.isPending}
        onConfirm={async () => {
          try {
            await actions.issueBill.mutateAsync(currentBill.id);
          } catch {
            // Mutation hook surfaces the error toast.
          }
        }}
      />
    </>
  );
}

function InfoRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="text-right text-foreground">{children}</dd>
    </div>
  );
}
