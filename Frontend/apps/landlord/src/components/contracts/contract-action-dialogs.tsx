import type { ContractDetail } from "@repo/types";
import { Button, Modal, Textarea, TextField, toast } from "@repo/ui";
import { AlertTriangle, CalendarPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { getActionErrorMessage } from "../../lib/errors";
import { formatContractEndDate } from "../../lib/format";
import { isMoneyInputValid } from "../../lib/money";
import { sanitizeMoneyInput } from "../../lib/property";
import { useContractActions } from "../../hooks/use-contracts";

export type ContractActionKind =
  | "activate"
  | "cancel"
  | "finish"
  | "terminate"
  | "liquidate"
  | "extend";

const META: Record<
  Exclude<ContractActionKind, "extend" | "activate">,
  { title: string; description: string; confirm: string; destructive: boolean }
> = {
  cancel: {
    title: "Huỷ hợp đồng",
    description:
      "Hợp đồng sẽ không thể tiếp tục. Phòng được giải phóng nếu không còn ràng buộc nào khác.",
    confirm: "Huỷ hợp đồng",
    destructive: true,
  },
  finish: {
    title: "Ghi nhận kết thúc hợp đồng",
    description:
      "Dùng khi hợp đồng đã hết hạn và hai bên đã hoàn tất bàn giao. Hợp đồng chuyển sang trạng thái Kết thúc.",
    confirm: "Xác nhận kết thúc",
    destructive: false,
  },
  terminate: {
    title: "Chấm dứt hợp đồng trước hạn",
    description:
      "Thao tác này dừng hợp đồng đang hiệu lực. Vui lòng ghi rõ lý do để lưu vào nhật ký.",
    confirm: "Chấm dứt hợp đồng",
    destructive: true,
  },
  liquidate: {
    title: "Thanh lý hợp đồng",
    description:
      "Chốt toàn bộ nghĩa vụ sau khi đã quyết toán cọc và công nợ. Hợp đồng chuyển sang trạng thái Thanh lý.",
    confirm: "Thanh lý",
    destructive: false,
  },
};

const addMonths = (date: string, months: number): string => {
  const base = new Date(`${date}T00:00:00`);
  if (Number.isNaN(base.getTime())) return "";
  base.setMonth(base.getMonth() + months);
  return base.toISOString().slice(0, 10);
};

export interface ContractActionDialogProps {
  kind: ContractActionKind | null;
  contract: ContractDetail;
  houseId: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activationBlockers?: readonly string[];
}

export function ContractActionDialog({
  kind,
  contract,
  houseId,
  open,
  onOpenChange,
  activationBlockers = [],
}: ContractActionDialogProps) {
  const actions = useContractActions(contract.id);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [endDate, setEndDate] = useState("");
  const [newRent, setNewRent] = useState("");
  const [effectiveFrom, setEffectiveFrom] = useState("");

  useEffect(() => {
    if (!open) return;
    setReason("");
    setNote("");
    setEndDate(
      contract.endDate === null || contract.endDate === ""
        ? ""
        : addMonths(contract.endDate.slice(0, 10), 12),
    );
    setNewRent("");
    setEffectiveFrom(new Date().toISOString().slice(0, 10));
  }, [open, contract.endDate]);

  if (kind === null) return null;

  const close = () => onOpenChange(false);
  const busy =
    actions.activate.isPending ||
    actions.cancel.isPending ||
    actions.finish.isPending ||
    actions.terminate.isPending ||
    actions.liquidate.isPending ||
    actions.extend.isPending;

  const submit = async () => {
    try {
      if (kind === "activate") {
        if (activationBlockers.length > 0) {
          toast.error("Hợp đồng chưa đủ điều kiện kích hoạt.");
          return;
        }
        await actions.activate.mutateAsync({ contractId: contract.id, houseId });
      } else if (kind === "cancel") {
        await actions.cancel.mutateAsync({
          contractId: contract.id,
          houseId,
          reason: reason.trim() === "" ? undefined : reason.trim(),
        });
      } else if (kind === "finish") {
        await actions.finish.mutateAsync({ contractId: contract.id, houseId });
      } else if (kind === "terminate") {
        await actions.terminate.mutateAsync({
          contractId: contract.id,
          houseId,
          reason: reason.trim() === "" ? undefined : reason.trim(),
        });
      } else if (kind === "liquidate") {
        await actions.liquidate.mutateAsync({
          contractId: contract.id,
          houseId,
          note: note.trim() === "" ? undefined : note.trim(),
        });
      } else {
        if (
          endDate === "" ||
          (contract.endDate !== null &&
            contract.endDate !== "" &&
            endDate <= contract.endDate.slice(0, 10))
        ) {
          toast.error("Ngày kết thúc mới phải sau ngày kết thúc hiện tại.");
          return;
        }
        if (newRent.trim() !== "" && !isMoneyInputValid(newRent)) {
          toast.error("Giá thuê mới không hợp lệ.");
          return;
        }
        if (newRent.trim() !== "" && effectiveFrom === "") {
          toast.error("Chọn ngày áp dụng giá thuê mới.");
          return;
        }
        await actions.extend.mutateAsync({
          contractId: contract.id,
          houseId,
          endDate,
          newRent: newRent.trim() === "" ? undefined : newRent.trim(),
          effectiveFrom: newRent.trim() === "" ? undefined : effectiveFrom,
          reason: reason.trim() === "" ? undefined : reason.trim(),
        });
      }
      close();
    } catch (error) {
      if (
        kind !== "activate" &&
        (error as { status?: number }).status !== 409
      ) {
        const action =
          kind === "cancel"
            ? "Không thể hủy hợp đồng"
            : kind === "finish"
              ? "Không thể kết thúc hợp đồng"
              : kind === "terminate"
                ? "Không thể chấm dứt hợp đồng"
                : kind === "liquidate"
                  ? "Không thể thanh lý hợp đồng"
                  : "Không thể gia hạn hợp đồng";
        toast.error(getActionErrorMessage(error, action, "hợp đồng"));
      }
    }
  };

  if (kind === "activate") {
    return (
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        title="Kích hoạt hợp đồng"
        description={`Hợp đồng ${contract.contractCode} sẽ chuyển sang trạng thái Đang hiệu lực và phòng được ghi nhận có người thuê.`}
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={busy}>
              Để sau
            </Button>
            <Button
              onClick={() => void submit()}
              loading={actions.activate.isPending}
              disabled={activationBlockers.length > 0}
            >
              Kích hoạt
            </Button>
          </>
        }
      >
        {activationBlockers.length > 0 ? (
          <div className="rounded-xl border border-status-yellow-fg/30 bg-status-yellow-bg/60 p-3">
            <p className="flex items-center gap-2 text-sm font-medium text-status-yellow-fg">
              <AlertTriangle className="size-4" strokeWidth={2} aria-hidden />
              Chưa đủ điều kiện kích hoạt
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-foreground/80">
              {activationBlockers.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="rounded-xl bg-muted/60 p-3 text-sm text-muted-foreground">
            Mọi điều kiện đã sẵn sàng. Sau khi kích hoạt, bạn có thể tạo hoá đơn
            và quản lý người ở.
          </p>
        )}
      </Modal>
    );
  }

  if (kind === "extend") {
    return (
      <Modal
        open={open}
        onOpenChange={onOpenChange}
        title="Gia hạn hợp đồng"
        description={`Gia hạn hợp đồng ${contract.contractCode} đang hiệu lực.`}
        footer={
          <>
            <Button variant="ghost" onClick={close} disabled={busy}>
              Huỷ
            </Button>
            <Button
              onClick={() => void submit()}
              loading={actions.extend.isPending}
              leftIcon={<CalendarPlus />}
            >
              Gia hạn
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            Ngày kết thúc hiện tại:{" "}
            <strong className="font-semibold text-foreground">
              {formatContractEndDate(contract.endDate)}
            </strong>
          </div>
          <TextField
            label="Ngày kết thúc mới"
            type="date"
            value={endDate}
            min={
              contract.endDate === null ? undefined : contract.endDate.slice(0, 10)
            }
            onChange={(event) => setEndDate(event.target.value)}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Giá thuê mới"
              inputMode="numeric"
              value={newRent}
              onChange={(event) =>
                setNewRent(sanitizeMoneyInput(event.target.value))
              }
              placeholder={contract.monthlyRent}
              optional
            />
            <TextField
              label="Áp dụng từ ngày"
              type="date"
              value={effectiveFrom}
              onChange={(event) => setEffectiveFrom(event.target.value)}
              disabled={newRent.trim() === ""}
              optional
            />
          </div>
          <Textarea
            label="Lý do gia hạn"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={2}
            maxLength={255}
            optional
          />
        </div>
      </Modal>
    );
  }

  const meta = META[kind];
  const needsReason = kind === "cancel" || kind === "terminate";

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={meta.title}
      description={meta.description}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>
            Đóng
          </Button>
          <Button
            variant={meta.destructive ? "destructive" : "primary"}
            onClick={() => void submit()}
            loading={busy}
          >
            {meta.confirm}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          {contract.contractCode} · Phòng {contract.room.roomNumber} ·{" "}
          {contract.tenant.fullName}
        </div>
        {needsReason ? (
          <Textarea
            label="Lý do"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            maxLength={500}
            placeholder="Ghi rõ lý do để lưu vào nhật ký hoạt động..."
            optional
          />
        ) : null}
        {kind === "liquidate" ? (
          <Textarea
            label="Ghi chú thanh lý"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={3}
            maxLength={2000}
            placeholder="Tình trạng tài sản, công nợ còn lại..."
            optional
          />
        ) : null}
      </div>
    </Modal>
  );
}
