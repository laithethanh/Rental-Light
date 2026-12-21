import type {
  DepositPayment,
  DepositRefundTransfer,
  HouseDeposit,
} from "@repo/types";
import { Button, ConfirmDialog, StatusBadge } from "@repo/ui";
import {
  BadgeCheck,
  Banknote,
  Building2,
  CalendarClock,
  DoorOpen,
  HandCoins,
  Info,
  Phone,
  ReceiptText,
  UserRound,
  Wallet,
  XCircle,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { useDepositActions, useDepositDetail } from "../../hooks/use-deposits";
import { displayOrDash, formatDateTimeValue, formatRelative } from "../../lib/format";
import { compareMoney, maxMoney, subMoney, sumMoney } from "../../lib/money";
import { DetailDrawer } from "../ui/detail-drawer";
import { InfoItem } from "../ui/info-item";
import { MoneyText } from "../ui/money-text";
import { CountdownBadge } from "./countdown-badge";
import { DepositCashPaymentDialog } from "./deposit-cash-payment-dialog";
import { ForfeitDepositDialog } from "./forfeit-deposit-dialog";
import { PaymentInstructionCard } from "./payment-instruction-card";
import { RefundTransferDialog } from "./refund-transfer-dialog";
import { RefundTransferList } from "./refund-transfer-list";

const REFUNDABLE_STATUSES: readonly HouseDeposit["status"][] = [
  "held",
  "converted",
  "forfeited",
];

const FORFEITABLE_STATUSES: readonly HouseDeposit["status"][] = [
  "held",
  "converted",
];

const committedOf = (transfers: readonly DepositRefundTransfer[]): string =>
  sumMoney(
    transfers
      .filter((transfer) => transfer.status === "pending" || transfer.status === "success")
      .map((transfer) => transfer.amount),
  );

function MoneyStat({
  label,
  value,
  tone = "default",
  hint,
}: {
  label: string;
  value: string;
  tone?: "default" | "received" | "overdue" | "deposit" | "neutral";
  hint?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-muted/20 px-3 py-2.5">
      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <MoneyText value={value} tone={tone} className="mt-0.5 block text-sm font-semibold" />
      {hint !== undefined ? (
        <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

function PaymentRow({ payment }: { payment: DepositPayment }) {
  return (
    <li className="rounded-xl border border-border bg-card px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-mono text-xs font-semibold text-foreground">
            {payment.paymentCode}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {payment.method === "cash"
              ? "Tiền mặt"
              : payment.method === "bank_transfer"
                ? "Chuyển khoản"
                : "Cấn trừ cọc"}{" "}
            · {formatDateTimeValue(payment.createdAt)}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusBadge domain="payment" status={payment.status} />
          <MoneyText value={payment.amount} className="text-xs" />
        </div>
      </div>
      {payment.rejectReason !== null && payment.rejectReason.trim() !== "" ? (
        <p className="mt-1.5 text-[11px] text-status-red-fg">{payment.rejectReason}</p>
      ) : null}
    </li>
  );
}

export interface DepositDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  depositId: number | null;
  houseId: number;
  canManage: boolean;
  canCancel?: boolean;
  canRecordCash?: boolean;
}

export function DepositDetailDrawer({
  open,
  onOpenChange,
  depositId,
  houseId,
  canManage,
  canCancel = false,
  canRecordCash = false,
}: DepositDetailDrawerProps) {
  const detailQuery = useDepositDetail(open ? depositId : null);
  const actions = useDepositActions(houseId);
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cashOpen, setCashOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setForfeitOpen(false);
      setTransferOpen(false);
      setCancelOpen(false);
      setCashOpen(false);
    }
  }, [open]);

  const deposit = detailQuery.data;

  if (deposit === undefined) {
    return (
      <DetailDrawer
        open={open}
        onOpenChange={onOpenChange}
        title="Chi tiết tiền cọc"
        width="xl"
        loading={detailQuery.isLoading}
        error={detailQuery.error}
        errorTitle="Không tải được chi tiết tiền cọc"
        onRetry={() => void detailQuery.refetch()}
        retrying={detailQuery.isFetching}
      >
        {null}
      </DetailDrawer>
    );
  }

  const committed = committedOf(deposit.refundTransfers);
  const maxForfeit = maxMoney(
    subMoney(subMoney(deposit.amount, committed), deposit.forfeitedAmount),
    "0",
  );
  const remainingRefund = maxMoney(
    subMoney(subMoney(deposit.amount, deposit.forfeitedAmount), committed),
    "0",
  );
  const canForfeit =
    canManage &&
    FORFEITABLE_STATUSES.includes(deposit.status) &&
    compareMoney(maxForfeit, 0) > 0;
  const canCreateTransfer =
    canManage &&
    REFUNDABLE_STATUSES.includes(deposit.status) &&
    compareMoney(remainingRefund, 0) > 0;
  const showCancelAction = canCancel && deposit.status === "pending";
  const showRecordCashAction =
    canRecordCash &&
    deposit.status === "pending" &&
    deposit.allowDirectPayment;
  const showFooter =
    canForfeit ||
    canCreateTransfer ||
    showCancelAction ||
    showRecordCashAction;
  const busy =
    actions.cancel.isPending ||
    actions.recordCash.isPending ||
    actions.forfeit.isPending ||
    actions.createTransfer.isPending;
  const noActionReason =
    deposit.status === "pending"
      ? !showCancelAction && !showRecordCashAction
        ? "Cọc đang chờ thanh toán nên chưa thể tịch thu hoặc tạo lệnh hoàn."
        : null
      : deposit.status === "refunded"
        ? "Cọc đã hoàn tất, không thể tịch thu hoặc tạo thêm lệnh hoàn."
        : deposit.status === "expired"
          ? "Cọc đã hết hạn giữ chỗ nên không thể xử lý thêm."
          : deposit.status === "canceled"
            ? "Cọc đã hủy nên không thể xử lý thêm."
            : !showFooter
              ? "Không còn phần cọc nào có thể tịch thu hoặc hoàn."
              : null;

  return (
    <>
      <DetailDrawer
        open={open}
        onOpenChange={onOpenChange}
        width="xl"
        title={<span className="font-mono">{deposit.depositCode}</span>}
        badge={<StatusBadge domain="deposit" status={deposit.status} />}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{deposit.tenant.fullName ?? "Khách thuê"}</span>
            <span aria-hidden>·</span>
            <span>Phòng {deposit.room.roomNumber}</span>
          </span>
        }
        footer={
          showFooter ? (
            <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              {showCancelAction ? (
                <Button
                  variant="outline"
                  size="md"
                  className="text-destructive hover:text-destructive"
                  disabled={busy}
                  leftIcon={<XCircle className="size-4" strokeWidth={1.9} />}
                  onClick={() => setCancelOpen(true)}
                >
                  Hủy cọc
                </Button>
              ) : null}
              {canForfeit ? (
                <Button
                  variant="outline"
                  size="md"
                  className="text-destructive hover:text-destructive"
                  disabled={busy}
                  onClick={() => setForfeitOpen(true)}
                >
                  Tịch thu cọc
                </Button>
              ) : null}
              {showRecordCashAction ? (
                <Button
                  size="md"
                  loading={actions.recordCash.isPending}
                  disabled={actions.cancel.isPending}
                  leftIcon={<Banknote className="size-4" strokeWidth={1.9} />}
                  onClick={() => setCashOpen(true)}
                >
                  Ghi nhận tiền mặt
                </Button>
              ) : null}
              {canCreateTransfer ? (
                <Button
                  size="md"
                  loading={actions.createTransfer.isPending}
                  disabled={actions.cancel.isPending}
                  leftIcon={<Banknote className="size-4" strokeWidth={1.9} />}
                  onClick={() => setTransferOpen(true)}
                >
                  Tạo lệnh hoàn
                </Button>
              ) : null}
            </div>
          ) : undefined
        }
      >
        <div className="space-y-5">
          {noActionReason !== null ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-3.5 py-3">
              <Info
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                strokeWidth={1.9}
                aria-hidden
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                {noActionReason}
              </p>
            </div>
          ) : null}

          <section className="rounded-2xl border border-border bg-muted/20 px-4 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Tiền cọc
                </p>
                <MoneyText
                  value={deposit.amount}
                  tone="deposit"
                  className="mt-0.5 block text-2xl font-semibold"
                />
              </div>
              <div className="flex flex-col items-end gap-1.5">
                {deposit.status === "pending" ? (
                  <CountdownBadge expiresAt={deposit.expiredAt} />
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Tạo {formatRelative(deposit.createdAt)}
                  </span>
                )}
                <span className="text-[11px] text-muted-foreground">
                  Hết hạn: {formatDateTimeValue(deposit.expiredAt)}
                </span>
              </div>
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-foreground">
              Khách thuê & phòng
            </h3>
            <div className="grid gap-2 sm:grid-cols-2">
              <InfoItem
                icon={<UserRound strokeWidth={1.9} />}
                label="Khách thuê"
                value={deposit.tenant.fullName ?? "Khách thuê"}
              />
              <InfoItem
                icon={<Phone strokeWidth={1.9} />}
                label="Điện thoại"
                value={
                  deposit.tenant.phone !== null &&
                  deposit.tenant.phone.trim() !== "" ? (
                    <a
                      href={`tel:${deposit.tenant.phone}`}
                      className="text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {deposit.tenant.phone}
                    </a>
                  ) : (
                    "-"
                  )
                }
              />
              <InfoItem
                icon={<DoorOpen strokeWidth={1.9} />}
                label="Phòng"
                value={deposit.room.roomNumber}
              />
              <InfoItem
                icon={<Building2 strokeWidth={1.9} />}
                label="Nhà trọ"
                value={deposit.room.house.name}
              />
              <InfoItem
                icon={<CalendarClock strokeWidth={1.9} />}
                label="Ngày tạo"
                value={formatDateTimeValue(deposit.createdAt)}
              />
              <InfoItem
                icon={<CalendarClock strokeWidth={1.9} />}
                label="Cập nhật"
                value={formatDateTimeValue(deposit.updatedAt)}
              />
            </div>
          </section>

          <section>
            <h3 className="mb-2 text-sm font-semibold text-foreground">
              Tình hình tiền cọc
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <MoneyStat label="Đã hoàn" value={deposit.refundAmount} tone="received" />
              <MoneyStat
                label="Đã tịch thu"
                value={deposit.forfeitedAmount}
                tone="overdue"
              />
              <MoneyStat
                label="Đang chờ / đã chuyển"
                value={committed}
                tone="neutral"
                hint="Bao gồm lệnh hoàn đang chờ và đã thành công."
              />
              <MoneyStat
                label="Còn có thể hoàn"
                value={remainingRefund}
                tone="deposit"
                hint={
                  compareMoney(remainingRefund, 0) > 0
                    ? undefined
                    : "Không còn phần cọc có thể hoàn."
                }
              />
            </div>
            {deposit.refundReason !== null && deposit.refundReason.trim() !== "" ? (
              <div className="mt-2 rounded-xl border border-border bg-muted/20 px-3 py-2.5">
                <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Lý do hoàn / tịch thu
                </p>
                <p className="mt-0.5 text-sm leading-relaxed text-foreground">
                  {deposit.refundReason}
                </p>
                {deposit.refundedAt !== null ? (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Ghi nhận lúc {formatDateTimeValue(deposit.refundedAt)}
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>

          {deposit.paymentInstruction !== null ? (
            <PaymentInstructionCard instruction={deposit.paymentInstruction} />
          ) : null}

          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
              <ReceiptText className="size-4 text-muted-foreground" strokeWidth={1.9} aria-hidden />
              Thanh toán
            </h3>
            {deposit.payments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border bg-muted/20 px-3.5 py-4 text-sm text-muted-foreground">
                Chưa có giao dịch thanh toán nào.
              </p>
            ) : (
              <ul className="space-y-2">
                {deposit.payments.map((payment) => (
                  <PaymentRow key={payment.id} payment={payment} />
                ))}
              </ul>
            )}
          </section>

          <section>
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Wallet className="size-4 text-muted-foreground" strokeWidth={1.9} aria-hidden />
              Lệnh hoàn cọc
            </h3>
            <RefundTransferList
              transfers={deposit.refundTransfers}
              canManage={canManage}
              onUpdate={async (transferId, status) => {
                await actions.updateTransfer.mutateAsync({
                  depositId: deposit.id,
                  transferId,
                  update:
                    status === "success"
                      ? { status, confirmedAt: new Date().toISOString() }
                      : { status },
                });
              }}
            />
          </section>

          <section className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/20 px-3 py-2.5">
            <BadgeCheck
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              strokeWidth={1.9}
              aria-hidden
            />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Số tiền hoàn thực tế được tính từ các lệnh hoàn thành công. Chỉ xác nhận
              “Đã chuyển” sau khi bạn đã chuyển tiền cho khách.
            </p>
          </section>

          <section className="flex items-center justify-between gap-2 rounded-xl border border-border bg-muted/20 px-3 py-2.5 text-sm">
            <span className="inline-flex items-center gap-2 text-muted-foreground">
              <HandCoins className="size-4" strokeWidth={1.9} aria-hidden />
              Mã cọc
            </span>
            <span className="font-mono text-xs font-medium text-foreground">
              {displayOrDash(deposit.depositCode)}
            </span>
          </section>
        </div>
      </DetailDrawer>

      {canForfeit ? (
        <ForfeitDepositDialog
          open={forfeitOpen}
          onOpenChange={setForfeitOpen}
          depositCode={deposit.depositCode}
          amount={deposit.amount}
          forfeitedAmount={deposit.forfeitedAmount}
          transfers={deposit.refundTransfers}
          onSubmit={async (values) => {
            await actions.forfeit.mutateAsync({
              depositId: deposit.id,
              forfeit: values,
            });
          }}
        />
      ) : null}

      {canCreateTransfer ? (
        <RefundTransferDialog
          open={transferOpen}
          onOpenChange={setTransferOpen}
          depositCode={deposit.depositCode}
          maxAmount={remainingRefund}
          onSubmit={async (input, idempotencyKey) => {
            await actions.createTransfer.mutateAsync({
              depositId: deposit.id,
              transfer: input,
              idempotencyKey,
            });
          }}
        />
      ) : null}

      {showCancelAction ? (
        <ConfirmDialog
          open={cancelOpen}
          onOpenChange={(next) => {
            if (!actions.cancel.isPending) setCancelOpen(next);
          }}
          title="Hủy cọc giữ phòng?"
          description={`Cọc ${deposit.depositCode} sẽ chuyển sang trạng thái Đã hủy. Phòng được giải phóng nếu không còn khoản giữ chỗ nào khác.`}
          confirmLabel="Hủy cọc"
          variant="destructive"
          loading={actions.cancel.isPending}
          onConfirm={async () => {
            await actions.cancel.mutateAsync(deposit.id);
            setCancelOpen(false);
          }}
        />
      ) : null}

      {showRecordCashAction ? (
        <DepositCashPaymentDialog
          open={cashOpen}
          onOpenChange={setCashOpen}
          depositCode={deposit.depositCode}
          amount={deposit.amount}
          tenantName={deposit.tenant.fullName ?? "Khách thuê"}
          roomNumber={deposit.room.roomNumber}
          onSubmit={async (idempotencyKey) => {
            await actions.recordCash.mutateAsync({
              depositId: deposit.id,
              idempotencyKey,
            });
          }}
        />
      ) : null}
    </>
  );
}
