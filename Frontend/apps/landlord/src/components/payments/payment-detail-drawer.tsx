import { formatDateTime, formatMoney } from "@repo/formatters";
import { Button, ConfirmDialog } from "@repo/ui";
import { useSession } from "@repo/ui/vite";
import {
  Banknote,
  CalendarClock,
  CircleUser,
  Clock,
  Hash,
  MessageSquareQuote,
  Printer,
  ReceiptText,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { usePaymentActions, usePaymentDetail } from "../../hooks/use-payments";
import { usePermissions } from "@repo/ui/vite";
import { compareMoney, subMoney, sumMoney } from "../../lib/money";
import { PERMISSION_CODES } from "@repo/types";
import {
  canPrintReceipt,
  PAYMENT_TONE,
  paymentTargetLabel,
} from "../../lib/payments";
import { DetailDrawer } from "../ui/detail-drawer";
import { InfoItem } from "../ui/info-item";
import { MoneyText } from "../ui/money-text";
import { CashPaymentDialog } from "./cash-payment-dialog";
import { ConfirmPaymentDialog } from "./confirm-payment-dialog";
import { PaymentAllocationTable } from "./payment-allocation-table";
import { PaymentMethodBadge, PaymentStatusBadge } from "./payment-badges";
import { PaymentProof } from "./payment-proof";
import { RejectPaymentDialog } from "./reject-payment-dialog";

export interface PaymentDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  paymentId: number | null;
  houseId: number | null;
}

export function PaymentDetailDrawer({
  open,
  onOpenChange,
  paymentId,
  houseId,
}: PaymentDetailDrawerProps) {
  const navigate = useNavigate();
  const detailQuery = usePaymentDetail(open ? paymentId : null, open);
  const payment = detailQuery.data ?? null;
  const effectiveHouseId = houseId ?? payment?.room?.houseId ?? null;
  const actions = usePaymentActions(effectiveHouseId);
  const { has } = usePermissions();
  const session = useSession();
  const currentUserId = session.user?.id ?? null;

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);

  const canConfirm = has(PERMISSION_CODES.PAYMENT_CONFIRM);
  const canCancel =
    has(PERMISSION_CODES.PAYMENT_CREATE) &&
    payment !== null &&
    currentUserId !== null &&
    payment.payer.id === currentUserId;

  const awaiting =
    payment !== null && payment.status === "awaiting_confirmation";
  const cancelable =
    payment !== null &&
    (payment.status === "pending" ||
      payment.status === "awaiting_confirmation");
  const printable = payment !== null && canPrintReceipt(payment.status);
  const primaryAllocation = payment?.allocations[0] ?? null;
  const primaryRemaining =
    primaryAllocation !== null &&
    primaryAllocation.billTotalAmount !== undefined &&
    primaryAllocation.billPaidAmount !== undefined
      ? subMoney(
          primaryAllocation.billTotalAmount,
          primaryAllocation.billPaidAmount,
        )
      : "0";
  const allocationTotal = payment?.allocations.length
    ? sumMoney(payment.allocations.map((allocation) => allocation.amount))
    : null;
  const canCollectCash =
    canConfirm &&
    effectiveHouseId !== null &&
    payment !== null &&
    payment.status === "success" &&
    payment.targetType === "bill" &&
    primaryAllocation !== null &&
    compareMoney(primaryRemaining, 0) > 0;

  const footer =
    payment === null ? undefined : (
      <>
        {canCancel && cancelable ? (
          <Button
            variant="ghost"
            leftIcon={<XCircle />}
            onClick={() => setCancelOpen(true)}
            className="text-destructive hover:text-destructive"
          >
            Hủy giao dịch
          </Button>
        ) : null}
        {awaiting && canConfirm ? (
          <Button
            variant="outline"
            onClick={() => setRejectOpen(true)}
            className="text-destructive"
          >
            Từ chối
          </Button>
        ) : null}
        {awaiting && canConfirm ? (
          <Button onClick={() => setConfirmOpen(true)}>
            Xác nhận thanh toán
          </Button>
        ) : null}
        {!awaiting && printable ? (
          <Button
            variant="outline"
            leftIcon={<Printer />}
            onClick={() => {
              onOpenChange(false);
              navigate(`/payments/${payment.id}/receipt`);
            }}
          >
            In biên nhận
          </Button>
        ) : null}
      </>
    );

  return (
    <>
      <DetailDrawer
        open={open}
        onOpenChange={onOpenChange}
        title={payment?.paymentCode ?? "Chi tiết giao dịch"}
        description={
          payment !== null ? paymentTargetLabel(payment) : "Đang tải dữ liệu"
        }
        badge={
          payment !== null ? (
            <PaymentStatusBadge status={payment.status} />
          ) : null
        }
        footer={footer}
        loading={detailQuery.isLoading}
        error={detailQuery.error}
        errorTitle="Không tải được chi tiết giao dịch"
        onRetry={() => void detailQuery.refetch()}
        retrying={detailQuery.isFetching}
      >
        {payment !== null ? (
          <div className="space-y-5">
            <section className="rounded-2xl border border-border bg-muted/20 px-4 py-4 text-center">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Số tiền giao dịch
              </p>
              <MoneyText
                value={payment.amount}
                tone={PAYMENT_TONE[payment.status]}
                className="metric-value mt-1 block text-3xl"
              />
              <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                <PaymentMethodBadge method={payment.method} />
                <PaymentStatusBadge status={payment.status} />
              </div>
            </section>

            {payment.status === "failed" &&
            payment.rejectReason !== null ? (
              <ReasonAlert
                tone="destructive"
                label="Lý do từ chối"
                message={payment.rejectReason}
              />
            ) : null}
            <section>
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Thông tin giao dịch
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <InfoItem
                  icon={<CircleUser />}
                  label="Người trả"
                  value={
                    <span>
                      {payment.payer.fullName}
                      {payment.payer.phone !== null ? (
                        <span className="block text-xs font-normal text-muted-foreground">
                          {payment.payer.phone}
                        </span>
                      ) : null}
                    </span>
                  }
                />
                <InfoItem
                  icon={<Hash />}
                  label="Phòng / Nhà"
                  value={
                    payment.room !== null
                      ? `${payment.room.roomNumber}${
                          payment.room.house !== null
                            ? ` · ${payment.room.house.name}`
                            : ""
                        }`
                      : "—"
                  }
                />
                <InfoItem
                  icon={<CalendarClock />}
                  label="Ngày tạo"
                  value={formatDateTime(payment.createdAt)}
                />
                <InfoItem
                  icon={<Clock />}
                  label="Ngày thanh toán"
                  value={
                    payment.paidAt !== null
                      ? formatDateTime(payment.paidAt)
                      : "Chưa ghi nhận"
                  }
                />
                {payment.confirmedAt !== null ? (
                  <InfoItem
                    icon={<ReceiptText />}
                    label="Đã xác nhận lúc"
                    value={formatDateTime(payment.confirmedAt)}
                  />
                ) : null}
                {payment.transferContent !== null ? (
                  <InfoItem
                    icon={<MessageSquareQuote />}
                    label="Nội dung chuyển khoản"
                    value={payment.transferContent}
                  />
                ) : null}
              </div>
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Chứng từ thanh toán
              </h3>
              <PaymentProof payment={payment} />
            </section>

            <section>
              <h3 className="mb-2 text-sm font-semibold text-foreground">
                Phân bổ thanh toán
              </h3>
              <PaymentAllocationTable
                allocations={payment.allocations}
                houseId={effectiveHouseId}
              />
              {allocationTotal !== null ? (
                <p className="mt-2 flex items-center justify-between gap-3 text-xs text-muted-foreground">
                  <span>Tổng phân bổ</span>
                  <span className="font-medium text-foreground">
                    {formatMoney(allocationTotal)}
                  </span>
                </p>
              ) : null}
            </section>

            {canCollectCash ? (
              <section className="rounded-xl border border-border bg-muted/20 px-3 py-3">
                <p className="text-xs text-muted-foreground">
                  Hóa đơn này vẫn còn số tiền chưa thu. Ghi nhận thêm nếu người
                  thuê thanh toán bằng tiền mặt.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  leftIcon={<Banknote />}
                  onClick={() => setCashOpen(true)}
                >
                  Thu phần còn lại
                </Button>
              </section>
            ) : null}
          </div>
        ) : null}
      </DetailDrawer>

      <ConfirmPaymentDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        payment={payment}
        loading={actions.confirm.isPending}
        onConfirm={async () => {
          if (payment === null) return;
          await actions.confirm.mutateAsync(payment.id);
        }}
      />

      <RejectPaymentDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        payment={payment}
        loading={actions.reject.isPending}
        onReject={async (rejectReason) => {
          if (payment === null) return;
          await actions.reject.mutateAsync({
            paymentId: payment.id,
            input: { rejectReason },
          });
        }}
      />

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        variant="destructive"
        title="Hủy giao dịch thanh toán?"
        description="Giao dịch sẽ chuyển sang trạng thái đã hủy và không thể khôi phục."
        confirmLabel="Hủy giao dịch"
        loading={actions.cancel.isPending}
        onConfirm={async () => {
          if (payment === null) return;
          await actions.cancel.mutateAsync(payment.id);
        }}
      >
        <p className="text-sm text-muted-foreground">
          {payment !== null
            ? `Giao dịch ${payment.paymentCode} trị giá ${formatMoney(payment.amount)}.`
            : null}
        </p>
      </ConfirmDialog>

      {primaryAllocation !== null ? (
        <CashPaymentDialog
          open={cashOpen}
          onOpenChange={setCashOpen}
          houseId={effectiveHouseId ?? 0}
          bill={{
            id: primaryAllocation.billId,
            billCode: primaryAllocation.billCode,
            remaining: primaryRemaining,
          }}
        />
      ) : null}
    </>
  );
}

function ReasonAlert({
  tone,
  label,
  message,
}: {
  tone: "destructive" | "muted";
  label: string;
  message: string;
}) {
  return (
    <div
      className={
        tone === "destructive"
          ? "rounded-xl border border-destructive/30 bg-destructive/5 px-3 py-2.5"
          : "rounded-xl border border-border bg-muted/40 px-3 py-2.5"
      }
    >
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={
          tone === "destructive"
            ? "mt-1 text-sm text-destructive"
            : "mt-1 text-sm text-foreground"
        }
      >
        {message}
      </p>
    </div>
  );
}
