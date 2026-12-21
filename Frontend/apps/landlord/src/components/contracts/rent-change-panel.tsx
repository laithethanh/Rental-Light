import type { ContractDetail, ContractRentChange } from "@repo/types";
import { Button, Modal, Textarea, TextField, toast } from "@repo/ui";
import { ArrowRight, ArrowUpRight, History, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import { getActionErrorMessage } from "../../lib/errors";
import { formatDateValue, formatVnd, remainingDaysLabel } from "../../lib/format";
import { isMoneyInputValid } from "../../lib/money";
import { sanitizeMoneyInput } from "../../lib/property";
import { useContractActions } from "../../hooks/use-contracts";

export interface RentChangeTimelineProps {
  changes: ContractRentChange[];
  currentRent: string;
}

export function RentChangeTimeline({
  changes,
  currentRent,
}: RentChangeTimelineProps) {
  const sorted = [...changes].sort((a, b) =>
    a.effectiveFrom.localeCompare(b.effectiveFrom),
  );
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
  const applied = sorted.filter((change) => change.effectiveFrom <= today);
  const effectiveRent =
    applied.length === 0 ? currentRent : applied[applied.length - 1].newRent;
  const upcomingCount = sorted.length - applied.length;

  return (
    <div className="space-y-4">
      <div className="surface-panel flex items-center justify-between gap-3 p-4">
        <div>
          <p className="text-xs text-muted-foreground">Giá thuê đang áp dụng</p>
          <p className="money mt-0.5 text-xl font-bold text-finance-received">
            {formatVnd(effectiveRent)}
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              / tháng
            </span>
          </p>
          {upcomingCount > 0 ? (
            <p className="mt-1 text-[11px] text-muted-foreground">
              {upcomingCount} lần điều chỉnh sắp có hiệu lực.
            </p>
          ) : null}
        </div>
        <span className="grid size-11 place-items-center rounded-xl bg-secondary text-secondary-foreground">
          <TrendingUp className="size-5" strokeWidth={1.9} aria-hidden />
        </span>
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 px-4 py-8 text-center">
          <History
            className="mx-auto size-5 text-muted-foreground"
            strokeWidth={1.8}
            aria-hidden
          />
          <p className="mt-2 text-sm font-medium text-foreground">
            Chưa có lần điều chỉnh giá
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Mọi thay đổi giá thuê sẽ được lưu lại kèm ngày áp dụng.
          </p>
        </div>
      ) : (
        <ol className="relative space-y-4 border-l border-border pl-5">
          {sorted.map((change, index) => {
            const previousRent =
              index === 0 ? currentRent : sorted[index - 1].newRent;
            const isUpcoming = change.effectiveFrom > today;
            return (
              <li key={change.id} className="relative">
                <span
                  className="absolute -left-[27px] top-1 grid size-3.5 place-items-center rounded-full border-2 border-card bg-primary"
                  aria-hidden
                />
                <div className="surface-panel p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="money flex flex-wrap items-center gap-1.5 text-sm font-semibold text-foreground">
                      <span className="text-xs font-normal text-muted-foreground line-through">
                        {formatVnd(previousRent)}
                      </span>
                      <ArrowRight
                        className="size-3.5 text-muted-foreground"
                        strokeWidth={2}
                        aria-hidden
                      />
                      <span>{formatVnd(change.newRent)}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        / tháng
                      </span>
                    </p>
                    <span
                      className={
                        isUpcoming
                          ? "inline-flex items-center gap-1 rounded-full bg-status-yellow-bg px-2 py-0.5 text-[11px] font-medium text-status-yellow-fg"
                          : "inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground"
                      }
                    >
                      <ArrowUpRight className="size-3" strokeWidth={2.2} aria-hidden />
                      {isUpcoming ? "Áp dụng" : "Từ"}{" "}
                      {formatDateValue(change.effectiveFrom)}
                    </span>
                  </div>
                  {change.reason !== null && change.reason.trim() !== "" ? (
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {change.reason}
                    </p>
                  ) : null}
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Ghi nhận {formatDateValue(change.createdAt)}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

export interface RentChangeDialogProps {
  contract: ContractDetail;
  houseId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RentChangeDialog({
  contract,
  houseId,
  open,
  onOpenChange,
}: RentChangeDialogProps) {
  const actions = useContractActions(contract.id);
  const [newRent, setNewRent] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (!open) return;
    setNewRent("");
    setEffectiveFrom(new Date().toISOString().slice(0, 10));
    setReason("");
  }, [open]);

  const submit = async () => {
    if (!isMoneyInputValid(newRent)) {
      toast.error("Nhập giá thuê mới hợp lệ.");
      return;
    }
    try {
      await actions.createRentChange.mutateAsync({
        contractId: contract.id,
        houseId,
        input: {
          newRent,
          effectiveFrom,
          reason: reason.trim() === "" ? null : reason.trim(),
        },
      });
      onOpenChange(false);
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể điều chỉnh giá thuê",
          "hợp đồng",
        ),
      );
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Điều chỉnh giá thuê"
      description="Giá mới sẽ áp dụng từ ngày bạn chọn và được lưu vào lịch sử hợp đồng."
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={actions.createRentChange.isPending}
          >
            Huỷ
          </Button>
          <Button
            onClick={() => void submit()}
            loading={actions.createRentChange.isPending}
          >
            Lưu thay đổi
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          Giá hiện tại{" "}
          <strong className="font-semibold text-foreground">
            {formatVnd(contract.monthlyRent)}
          </strong>
          {contract.endDate !== null && contract.endDate !== "" ? (
            <span className="ml-2">
              · Hết hạn {remainingDaysLabel(contract.endDate) ?? ""}
            </span>
          ) : null}
        </div>
        <TextField
          label="Giá thuê mới"
          inputMode="numeric"
          value={newRent}
          onChange={(event) => setNewRent(sanitizeMoneyInput(event.target.value))}
          required
          hint={newRent === "" ? undefined : formatVnd(newRent)}
        />
        <TextField
          label="Áp dụng từ ngày"
          type="date"
          value={effectiveFrom}
          onChange={(event) => setEffectiveFrom(event.target.value)}
          required
        />
        <Textarea
          label="Lý do"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={2}
          maxLength={255}
          placeholder="Ví dụ: điều chỉnh theo giá thị trường..."
          optional
        />
      </div>
    </Modal>
  );
}
