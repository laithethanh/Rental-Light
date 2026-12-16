import type { DepositRefundTransfer } from "@repo/types";
import { Button, ConfirmDialog, StatusBadge } from "@repo/ui";
import { Banknote, Check, Landmark, X } from "lucide-react";
import { useState } from "react";
import { displayOrDash, formatDateTimeValue } from "../../lib/format";
import { MoneyText } from "../ui/money-text";

const METHOD_LABEL: Record<string, string> = {
  cash: "Tiền mặt",
  bank_transfer: "Chuyển khoản",
};

type UpdateAction = "success" | "failed";

const ACTION_COPY: Record<
  UpdateAction,
  { title: string; description: string; confirmLabel: string; variant: "primary" | "destructive" }
> = {
  success: {
    title: "Xác nhận đã chuyển tiền?",
    description:
      "Lệnh hoàn chuyển sang trạng thái thành công và được tính vào số tiền đã hoàn của cọc.",
    confirmLabel: "Đã chuyển tiền",
    variant: "primary",
  },
  failed: {
    title: "Đánh dấu lệnh chuyển thất bại?",
    description:
      "Lệnh hoàn sẽ không được tính vào số tiền đã hoàn. Bạn có thể tạo lệnh mới sau đó.",
    confirmLabel: "Đánh dấu thất bại",
    variant: "destructive",
  },
};

export interface RefundTransferListProps {
  transfers: readonly DepositRefundTransfer[];
  canManage: boolean;
  onUpdate: (transferId: number, status: UpdateAction) => Promise<void>;
}

export function RefundTransferList({
  transfers,
  canManage,
  onUpdate,
}: RefundTransferListProps) {
  const [pending, setPending] = useState<{
    transfer: DepositRefundTransfer;
    action: UpdateAction;
  } | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  if (transfers.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-border bg-muted/20 px-3.5 py-4 text-sm text-muted-foreground">
        Chưa có lệnh hoàn cọc nào.
      </p>
    );
  }

  return (
    <>
      <ul className="space-y-2">
        {transfers.map((transfer) => {
          const isBank = transfer.transferMethod === "bank_transfer";
          const canUpdate = canManage && transfer.status === "pending";

          return (
            <li
              key={transfer.id}
              className="rounded-xl border border-border bg-card px-3 py-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-2">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                    {isBank ? (
                      <Landmark className="size-3.5" strokeWidth={1.9} aria-hidden />
                    ) : (
                      <Banknote className="size-3.5" strokeWidth={1.9} aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0">
                    <MoneyText
                      value={transfer.amount}
                      tone="deposit"
                      className="text-sm font-semibold"
                    />
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {METHOD_LABEL[transfer.transferMethod] ?? transfer.transferMethod}
                      {transfer.transferCode !== null && transfer.transferCode.trim() !== ""
                        ? ` · ${transfer.transferCode}`
                        : ""}
                    </p>
                  </div>
                </div>
                <StatusBadge domain="refund_transfer" status={transfer.status} />
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                <span>Tạo: {formatDateTimeValue(transfer.createdAt)}</span>
                {transfer.confirmedAt !== null ? (
                  <span>Xác nhận: {formatDateTimeValue(transfer.confirmedAt)}</span>
                ) : null}
              </div>

              {transfer.receiverAccount !== null &&
              transfer.receiverAccount.trim() !== "" ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  Người nhận: {transfer.receiverAccount}
                </p>
              ) : null}

              {transfer.note !== null && transfer.note.trim() !== "" ? (
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {displayOrDash(transfer.note)}
                </p>
              ) : null}

              {canUpdate ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    loading={busyId === transfer.id}
                    leftIcon={<Check className="size-3.5" strokeWidth={2.2} />}
                    onClick={() => setPending({ transfer, action: "success" })}
                  >
                    Đã chuyển
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    disabled={busyId === transfer.id}
                    leftIcon={<X className="size-3.5" strokeWidth={2.2} />}
                    onClick={() => setPending({ transfer, action: "failed" })}
                  >
                    Thất bại
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(next) => {
          if (!next) setPending(null);
        }}
        title={pending === null ? "" : ACTION_COPY[pending.action].title}
        description={
          pending === null ? undefined : ACTION_COPY[pending.action].description
        }
        confirmLabel={
          pending === null ? "Xác nhận" : ACTION_COPY[pending.action].confirmLabel
        }
        variant={pending === null ? "primary" : ACTION_COPY[pending.action].variant}
        loading={busyId !== null}
        onConfirm={async () => {
          if (pending === null) return;
          const { transfer, action } = pending;
          setBusyId(transfer.id);
          try {
            await onUpdate(transfer.id, action);
            setPending(null);
          } finally {
            setBusyId(null);
          }
        }}
      >
        {pending !== null ? (
          <p className="text-sm text-muted-foreground">
            Lệnh hoàn{" "}
            <MoneyText value={pending.transfer.amount} className="text-sm" /> cho cọc
            này sẽ được cập nhật.
          </p>
        ) : null}
      </ConfirmDialog>
    </>
  );
}
