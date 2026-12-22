import type {
  Bill,
  ContractDetail,
  Settlement,
  SettlementInput,
} from "@repo/types";
import {
  Button,
  ConfirmDialog,
  DateField,
  EmptyState,
  Modal,
  StatusBadge,
  Textarea,
  TextField,
} from "@repo/ui";
import { Select } from "../ui/select";
import {
  AlertTriangle,
  CheckCircle2,
  ReceiptText,
  Scale,
  ShieldAlert,
  Wallet,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useContractActions, useContractDetail } from "../../hooks/use-contracts";
import {
  useContractBillOptions,
  useContractSettlement,
  useSettlementActions,
} from "../../hooks/use-settlements";
import { usePermissions } from "@repo/ui/vite";
import { getActionErrorMessage } from "../../lib/errors";
import {
  formatDateValue,
  formatDateTimeValue,
  formatVnd,
} from "../../lib/format";
import { PERMISSION_CODES } from "@repo/types";
import { addMoney } from "../../lib/money";
import { ErrorBlock, LoadingBlock } from "../ui/states";

const MONEY_INPUT = /^\d+(\.\d{1,2})?$/;
const SETTLEMENT_BILL_STATUSES = new Set(["unpaid", "partial", "paid", "overdue"]);

export interface SettlementWorkspaceProps {
  contractId: number;
  houseId: number;
}

interface SettlementFormValues {
  finalBillId: string;
  damageDeduction: string;
  otherDeduction: string;
  debtDueDate: string;
  note: string;
}

const emptyForm: SettlementFormValues = {
  finalBillId: "",
  damageDeduction: "0",
  otherDeduction: "0",
  debtDueDate: "",
  note: "",
};

function formFromSettlement(settlement: Settlement): SettlementFormValues {
  return {
    finalBillId:
      settlement.finalBillId === null ? "" : String(settlement.finalBillId),
    damageDeduction: settlement.damageDeduction,
    otherDeduction: settlement.otherDeduction,
    debtDueDate: settlement.debtDueDate?.slice(0, 10) ?? "",
    note: settlement.note ?? "",
  };
}

function validateMoney(value: string, label: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return null;
  if (!MONEY_INPUT.test(trimmed)) {
    return `${label} phải là số không âm, tối đa 2 chữ số thập phân.`;
  }
  return null;
}

export function SettlementWorkspace({
  contractId,
  houseId,
}: SettlementWorkspaceProps) {
  const permissions = usePermissions();
  const contractQuery = useContractDetail(contractId);
  const settlementQuery = useContractSettlement(contractId);
  const billsQuery = useContractBillOptions(houseId, contractId);
  const actions = useSettlementActions(houseId);
  const contractActions = useContractActions(contractId);

  const [createOpen, setCreateOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [completeOpen, setCompleteOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);

  if (permissions.isLoading || contractQuery.isLoading) {
    return <LoadingBlock label="Đang tải thông tin quyết toán..." />;
  }

  if (!permissions.has(PERMISSION_CODES.CONTRACT_VIEW)) {
    return (
      <EmptyState
        icon={<ShieldAlert className="size-5" strokeWidth={1.8} />}
        title="Không có quyền truy cập"
        description="Tài khoản của bạn không có quyền xem hợp đồng và quyết toán."
      />
    );
  }

  if (contractQuery.isError || contractQuery.data === undefined) {
    return (
      <ErrorBlock
        error={contractQuery.error}
        title="Không tải được hợp đồng"
        onRetry={() => void contractQuery.refetch()}
        retrying={contractQuery.isFetching}
      />
    );
  }

  const contract = contractQuery.data;
  const canManage = permissions.has(PERMISSION_CODES.SETTLEMENT_MANAGE);
  const canFinishContract = permissions.has(PERMISSION_CODES.CONTRACT_MANAGE);

  if (settlementQuery.isLoading) {
    return <LoadingBlock label="Đang tải bản quyết toán..." />;
  }

  if (settlementQuery.isError) {
    return (
      <ErrorBlock
        error={settlementQuery.error}
        title="Không tải được bản quyết toán"
        onRetry={() => void settlementQuery.refetch()}
        retrying={settlementQuery.isFetching}
      />
    );
  }

  const settlement = settlementQuery.data ?? null;
  const eligibleForCreate = ["active", "terminated", "finished"].includes(
    contract.status,
  );

  return (
    <div className="space-y-4">
      <ContractSummary contract={contract} />

      {settlement === null ? (
        <EmptyState
          icon={<Scale className="size-5" strokeWidth={1.8} />}
          title="Chưa có bản quyết toán"
          description={
            eligibleForCreate
              ? "Lập bản quyết toán để chốt tiền cọc, khấu trừ công nợ và các khoản bồi thường trước khi thanh lý hợp đồng."
              : "Hợp đồng chưa đủ điều kiện lập quyết toán. Cần hợp đồng đang hiệu lực, đã kết thúc hoặc đã chấm dứt."
          }
          action={
            canManage && eligibleForCreate ? (
              <Button
                leftIcon={<ReceiptText />}
                onClick={() => setCreateOpen(true)}
              >
                Lập bản quyết toán
              </Button>
            ) : undefined
          }
        />
      ) : (
        <SettlementDetail
          settlement={settlement}
          contract={contract}
          bills={billsQuery.data ?? []}
          canManage={canManage}
          savePending={actions.update.isPending}
          confirmPending={actions.confirm.isPending}
          onSave={async (input) => {
            await actions.update.mutateAsync({
              contractId,
              settlementId: settlement.id,
              input,
            });
          }}
          onConfirm={() => setConfirmOpen(true)}
          onComplete={() => setCompleteOpen(true)}
          canFinishContract={canFinishContract}
          finishPending={contractActions.finish.isPending}
          onFinish={() => setFinishOpen(true)}
          handoversHref={`/houses/${houseId}/contracts/${contractId}?tab=handovers&action=handover`}
        />
      )}

      {canManage ? (
        <CreateSettlementModal
          open={createOpen}
          onOpenChange={setCreateOpen}
          bills={billsQuery.data ?? []}
          loading={actions.create.isPending}
          onCreate={async (input) => {
            await actions.create.mutateAsync({ contractId, input });
            setCreateOpen(false);
          }}
        />
      ) : null}

      {settlement !== null ? (
        <>
          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Xác nhận bản quyết toán?"
            description="Sau khi xác nhận, các khoản cọc và công nợ được chốt theo bản quyết toán. Hãy kiểm tra kỹ trước khi tiếp tục."
            confirmLabel="Xác nhận quyết toán"
            loading={actions.confirm.isPending}
            onConfirm={async () => {
              try {
                await actions.confirm.mutateAsync({
                  contractId,
                  settlementId: settlement.id,
                });
                setConfirmOpen(false);
              } catch {
                return;
              }
            }}
          />

          <ConfirmDialog
            open={completeOpen}
            onOpenChange={setCompleteOpen}
            variant="destructive"
            title="Hoàn tất quyết toán và kết thúc hợp đồng?"
            description="Thao tác này sẽ hoàn tất quyết toán, cấn trừ hoàn cọc hoặc tạo công nợ còn lại, cập nhật trả phòng, thanh lý hợp đồng và giải phóng phòng. Không thể hoàn tác."
            confirmLabel="Hoàn tất quyết toán"
            loading={actions.complete.isPending}
            onConfirm={async () => {
              try {
                await actions.complete.mutateAsync({
                  contractId,
                  settlementId: settlement.id,
                });
                setCompleteOpen(false);
              } catch {
                return;
              }
            }}
          >
            <div className="space-y-2 rounded-xl border border-destructive/25 bg-destructive/[0.04] p-3 text-sm">
              <p className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Tiền cọc đang giữ</span>
                <strong className="money">{formatVnd(settlement.depositHeld)}</strong>
              </p>
              <p className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Khấu trừ công nợ</span>
                <strong className="money">{formatVnd(settlement.unpaidDeduction)}</strong>
              </p>
              <p className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Tiền cần hoàn</span>
                <strong className="money text-finance-received">
                  {formatVnd(settlement.refundAmount)}
                </strong>
              </p>
              <p className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">Còn phải thu</span>
                <strong className="money text-finance-outstanding">
                  {formatVnd(settlement.amountDue)}
                </strong>
              </p>
            </div>
          </ConfirmDialog>

          <ConfirmDialog
            open={finishOpen}
            onOpenChange={setFinishOpen}
            title="Kết thúc hợp đồng?"
            description="Bản quyết toán đã được xác nhận. Kết thúc hợp đồng để chuyển sang bước ký biên bản bàn giao trả phòng và hoàn tất quyết toán."
            confirmLabel="Kết thúc hợp đồng"
            loading={contractActions.finish.isPending}
            onConfirm={async () => {
              try {
                await contractActions.finish.mutateAsync({ contractId, houseId });
                setFinishOpen(false);
              } catch {
                return;
              }
            }}
          />
        </>
      ) : null}
    </div>
  );
}

function ContractSummary({ contract }: { contract: ContractDetail }) {
  return (
    <section className="surface-panel flex flex-wrap items-center justify-between gap-3 p-4">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-sm font-semibold text-foreground">
            {contract.contractCode}
          </span>
          <StatusBadge domain="contract" status={contract.status} />
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Phòng {contract.room.roomNumber} · {contract.tenant.fullName ?? "-"} ·{" "}
          {formatDateValue(contract.startDate)} –{" "}
          {contract.endDate === null
            ? "Không thời hạn"
            : formatDateValue(contract.endDate)}
        </p>
      </div>
      <div className="text-right">
        <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
          Giá thuê
        </p>
        <p className="money text-sm font-semibold text-foreground">
          {formatVnd(contract.monthlyRent)}
        </p>
      </div>
    </section>
  );
}

function SettlementDetail({
  settlement,
  contract,
  bills,
  canManage,
  canFinishContract,
  savePending,
  finishPending,
  confirmPending,
  onSave,
  onConfirm,
  onComplete,
  onFinish,
  handoversHref,
}: {
  settlement: Settlement;
  contract: ContractDetail;
  bills: Bill[];
  canManage: boolean;
  canFinishContract: boolean;
  savePending: boolean;
  finishPending: boolean;
  confirmPending: boolean;
  onSave: (input: SettlementInput) => Promise<void>;
  onConfirm: () => void;
  onComplete: () => void;
  onFinish: () => void;
  handoversHref: string;
}) {
  const writable = canManage && settlement.status === "draft";
  const contractReadyForCompletion =
    contract.status === "finished" || contract.status === "terminated";
  const completionAvailable =
    settlement.status === "confirmed" && contractReadyForCompletion;
  const moveOutHandover =
    contract.handovers.find((handover) => handover.type === "move_out") ??
    null;
  const handoverSigned =
    moveOutHandover !== null &&
    moveOutHandover.tenantSignedAt !== null &&
    moveOutHandover.landlordSignedAt !== null;
  const canComplete = canManage && completionAvailable && handoverSigned;
  const showCompleteButton = canManage && completionAvailable;
  const [values, setValues] = useState<SettlementFormValues>(() =>
    formFromSettlement(settlement),
  );
  const [error, setError] = useState<string | null>(null);
  const [localSaving, setLocalSaving] = useState(false);

  useEffect(() => {
    setValues(formFromSettlement(settlement));
    setError(null);
  }, [settlement]);

  const billOptions = useMemo(
    () =>
      bills.filter((bill) => SETTLEMENT_BILL_STATUSES.has(bill.status)),
    [bills],
  );

  const dirty = useMemo(() => {
    const initial = formFromSettlement(settlement);
    return (
      initial.finalBillId !== values.finalBillId ||
      initial.damageDeduction !== values.damageDeduction.trim() ||
      initial.otherDeduction !== values.otherDeduction.trim() ||
      initial.debtDueDate !== values.debtDueDate ||
      initial.note !== values.note.trim()
    );
  }, [settlement, values]);

  const save = async () => {
    const initial = formFromSettlement(settlement);
    const damage = values.damageDeduction.trim();
    const other = values.otherDeduction.trim();
    const damageError = validateMoney(damage, "Khấu trừ hư hỏng");
    const otherError = validateMoney(other, "Khấu trừ khác");
    if (damageError !== null) {
      setError(damageError);
      return;
    }
    if (otherError !== null) {
      setError(otherError);
      return;
    }

    const input: SettlementInput = {};
    if (initial.finalBillId !== values.finalBillId) {
      input.finalBillId =
        values.finalBillId === "" ? null : Number(values.finalBillId);
    }
    if (initial.damageDeduction !== damage) input.damageDeduction = damage;
    if (initial.otherDeduction !== other) input.otherDeduction = other;
    if (initial.debtDueDate !== values.debtDueDate) {
      input.debtDueDate = values.debtDueDate === "" ? null : values.debtDueDate;
    }
    if (initial.note !== values.note.trim()) {
      input.note = values.note.trim() === "" ? null : values.note.trim();
    }
    if (Object.keys(input).length === 0) return;

    setLocalSaving(true);
    setError(null);
    try {
      await onSave(input);
    } catch (saveError) {
      setError(
        getActionErrorMessage(
          saveError,
          "Không thể lưu quyết toán",
          "quyết toán hoặc hợp đồng",
        ),
      );
    } finally {
      setLocalSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="surface-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">
                Tổng hợp quyết toán
              </h2>
              <StatusBadge domain="settlement" status={settlement.status} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Cập nhật lần cuối {formatDateTimeValue(settlement.updatedAt)}
            </p>
          </div>
          {canManage ? (
            <div className="flex flex-wrap gap-2">
              {settlement.status === "draft" ? (
                <>
                  <Button
                    variant="outline"
                    loading={confirmPending}
                    disabled={dirty || localSaving}
                    leftIcon={<CheckCircle2 />}
                    onClick={onConfirm}
                  >
                    Xác nhận quyết toán
                  </Button>
                </>
              ) : null}
              {settlement.status === "confirmed" &&
              contract.status === "active" &&
              canFinishContract ? (
                <Button
                  variant="outline"
                  loading={finishPending}
                  leftIcon={<CheckCircle2 />}
                  onClick={onFinish}
                >
                  Kết thúc hợp đồng
                </Button>
              ) : null}
              {showCompleteButton ? (
                <Button
                  variant="destructive"
                  leftIcon={<AlertTriangle />}
                  disabled={!handoverSigned}
                  onClick={onComplete}
                >
                  Hoàn tất quyết toán
                </Button>
              ) : null}
              {completionAvailable && !handoverSigned ? (
                <Link to={handoversHref}>
                  <Button variant="outline">Bàn giao trả phòng</Button>
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>

        {settlement.status === "draft" && canManage && dirty ? (
          <p className="mt-3 rounded-lg bg-status-yellow-bg/50 px-3 py-2 text-xs text-status-yellow-fg">
            Bạn có thay đổi chưa lưu. Lưu thay đổi trước khi xác nhận quyết toán.
          </p>
        ) : null}
        {settlement.status === "draft" && canManage && !dirty ? (
          <p className="mt-3 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            Kiểm tra kỹ các khoản trước khi xác nhận. Sau khi xác nhận, bản quyết
            toán không thể chỉnh sửa.
          </p>
        ) : null}
        {settlement.status === "confirmed" &&
        (contract.status === "active" ||
          contract.status === "liquidated") ? (
          <p className="mt-3 rounded-lg bg-status-yellow-bg/50 px-3 py-2 text-xs text-status-yellow-fg">
            {contract.status === "active" && canFinishContract
              ? "Bản quyết toán đã xác nhận. Nhấn “Kết thúc hợp đồng” để chuyển hợp đồng sang trạng thái kết thúc, sau đó ký biên bản bàn giao trả phòng và hoàn tất quyết toán."
              : "Cần kết thúc hoặc chấm dứt hợp đồng trước khi hoàn tất quyết toán."}
          </p>
        ) : null}
        {canManage && completionAvailable && !handoverSigned ? (
          <p className="mt-3 rounded-lg bg-status-yellow-bg/50 px-3 py-2 text-xs text-status-yellow-fg">
            {moveOutHandover === null
              ? "Chưa có biên bản bàn giao trả phòng. Hãy lập biên bản và ký đủ hai bên trước khi hoàn tất quyết toán."
              : "Biên bản bàn giao trả phòng chưa có đủ chữ ký của người thuê và chủ trọ. Hãy ký đủ hai bên trước khi hoàn tất quyết toán."}
          </p>
        ) : null}
        {settlement.status === "completed" ? (
          <p className="mt-3 rounded-lg bg-status-green-bg/50 px-3 py-2 text-xs text-status-green-fg">
            Quyết toán đã hoàn tất
            {settlement.settledAt === null
              ? ""
              : ` lúc ${formatDateTimeValue(settlement.settledAt)}`}
            . Dữ liệu chỉ xem.
          </p>
        ) : null}

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          <MoneyCard
            icon={<Wallet />}
            label="Tiền cọc đang giữ"
            value={settlement.depositHeld}
            tone="deposit"
          />
          <MoneyCard
            icon={<ReceiptText />}
            label="Khấu trừ công nợ"
            value={settlement.unpaidDeduction}
            tone="outstanding"
          />
          <MoneyCard
            icon={<CheckCircle2 />}
            label="Tiền cần hoàn"
            value={settlement.refundAmount}
            tone="received"
          />
          <MoneyCard
            icon={<AlertTriangle />}
            label="Còn phải thu"
            value={settlement.amountDue}
            tone="overdue"
          />
        </div>

        <div className="mt-4 space-y-1.5 rounded-xl bg-muted/40 px-3.5 py-3 text-xs text-muted-foreground">
          <p className="flex items-center justify-between gap-3">
            <span>Tổng khấu trừ</span>
            <strong className="money text-foreground">
              {formatVnd(
                addMoney(
                  settlement.damageDeduction,
                  settlement.otherDeduction,
                ),
              )}
            </strong>
          </p>
          <p className="flex items-center justify-between gap-3">
            <span>Hạn thanh toán công nợ</span>
            <strong className="text-foreground">
              {settlement.debtDueDate === null
                ? "-"
                : formatDateValue(settlement.debtDueDate)}
            </strong>
          </p>
        </div>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Các khoản hoàn cọc và công nợ do hệ thống tính từ cọc, hóa đơn chưa
          thanh toán và khấu trừ. Hợp đồng {contract.contractCode}.
        </p>
      </section>

      <section className="surface-panel space-y-3 p-4 sm:p-5">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Khoản khấu trừ & ghi chú
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {settlement.status === "draft"
              ? "Cập nhật hóa đơn chốt, khấu trừ và hạn công nợ."
              : "Thông tin đã chốt theo bản quyết toán."}
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="Hóa đơn chốt"
            value={values.finalBillId}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                finalBillId: event.target.value,
              }))
            }
            disabled={!writable || savePending || localSaving}
          >
            <option value="">Không chọn hóa đơn chốt</option>
            {billOptions.map((bill) => (
              <option key={bill.id} value={bill.id}>
                {bill.billCode} · {bill.periodStart} – {bill.periodEnd} ·{" "}
                {formatVnd(bill.totalAmount)}
              </option>
            ))}
          </Select>
          <DateField
            label="Hạn thanh toán công nợ"
            value={values.debtDueDate}
            onChange={(value) =>
              setValues((current) => ({
                ...current,
                debtDueDate: value,
              }))
            }
            disabled={!writable || savePending || localSaving}
          />
          <TextField
            label="Khấu trừ hư hỏng"
            inputMode="decimal"
            value={values.damageDeduction}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                damageDeduction: event.target.value,
              }))
            }
            disabled={!writable || savePending || localSaving}
          />
          <TextField
            label="Khấu trừ khác"
            inputMode="decimal"
            value={values.otherDeduction}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                otherDeduction: event.target.value,
              }))
            }
            disabled={!writable || savePending || localSaving}
          />
        </div>

        <Textarea
          label="Ghi chú quyết toán"
          value={values.note}
          onChange={(event) =>
            setValues((current) => ({ ...current, note: event.target.value }))
          }
          maxLength={2000}
          disabled={!writable || savePending || localSaving}
          placeholder="Thỏa thuận về khấu trừ, hoàn cọc hoặc công nợ còn lại..."
        />

        {error !== null ? (
          <p className="text-xs text-destructive">{error}</p>
        ) : null}

        {writable ? (
          <div className="flex justify-end">
            <Button
              loading={savePending || localSaving}
              disabled={!dirty}
              onClick={() => void save()}
            >
              Lưu thay đổi
            </Button>
          </div>
        ) : null}
      </section>

      {showCompleteButton ? (
        <Button
          variant="destructive"
          fullWidth
          leftIcon={<CheckCircle2 />}
          disabled={!canComplete}
          onClick={onComplete}
        >
          Hoàn tất quyết toán
        </Button>
      ) : null}
    </div>
  );
}

function MoneyCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  tone: "deposit" | "outstanding" | "received" | "overdue";
}) {
  const toneClass = {
    deposit: "text-finance-deposit",
    outstanding: "text-finance-outstanding",
    received: "text-finance-received",
    overdue: "text-finance-overdue",
  }[tone];

  return (
    <div className="rounded-xl border border-border bg-muted/20 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </p>
        <span className="text-muted-foreground [&_svg]:size-4" aria-hidden>
          {icon}
        </span>
      </div>
      <p className={`money mt-1.5 text-lg font-bold ${toneClass}`}>
        {formatVnd(value)}
      </p>
    </div>
  );
}

function CreateSettlementModal({
  open,
  onOpenChange,
  bills,
  loading,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bills: Bill[];
  loading: boolean;
  onCreate: (input: SettlementInput) => Promise<void>;
}) {
  const [values, setValues] = useState<SettlementFormValues>(emptyForm);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setValues(emptyForm);
      setError(null);
    }
  }, [open]);

  const options = useMemo(
    () => bills.filter((bill) => SETTLEMENT_BILL_STATUSES.has(bill.status)),
    [bills],
  );

  const submit = async () => {
    const damage = values.damageDeduction.trim();
    const other = values.otherDeduction.trim();
    const damageError = validateMoney(damage, "Khấu trừ hư hỏng");
    const otherError = validateMoney(other, "Khấu trừ khác");
    if (damageError !== null) {
      setError(damageError);
      return;
    }
    if (otherError !== null) {
      setError(otherError);
      return;
    }

    const input: SettlementInput = {};
    if (values.finalBillId !== "") {
      input.finalBillId = Number(values.finalBillId);
    }
    if (damage !== "") input.damageDeduction = damage;
    if (other !== "") input.otherDeduction = other;
    if (values.debtDueDate !== "") input.debtDueDate = values.debtDueDate;
    if (values.note.trim() !== "") input.note = values.note.trim();

    try {
      await onCreate(input);
    } catch (createError) {
      setError(
        getActionErrorMessage(
          createError,
          "Không thể lập bản quyết toán",
          "quyết toán hoặc hợp đồng",
        ),
      );
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!loading) onOpenChange(next);
      }}
      title="Lập bản quyết toán"
      description="Hệ thống tự tính tiền cọc, công nợ chưa thanh toán và số tiền hoàn hoặc còn phải thu."
      footer={
        <>
          <Button
            variant="outline"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            Hủy
          </Button>
          <Button loading={loading} onClick={() => void submit()}>
            Lập quyết toán
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Select
          label="Hóa đơn chốt"
          value={values.finalBillId}
          onChange={(event) =>
            setValues((current) => ({
              ...current,
              finalBillId: event.target.value,
            }))
          }
          disabled={loading}
        >
          <option value="">Không chọn hóa đơn chốt</option>
          {options.map((bill) => (
            <option key={bill.id} value={bill.id}>
              {bill.billCode} · {bill.periodStart} – {bill.periodEnd} ·{" "}
              {formatVnd(bill.totalAmount)}
            </option>
          ))}
        </Select>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField
            label="Khấu trừ hư hỏng"
            inputMode="decimal"
            value={values.damageDeduction}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                damageDeduction: event.target.value,
              }))
            }
            disabled={loading}
          />
          <TextField
            label="Khấu trừ khác"
            inputMode="decimal"
            value={values.otherDeduction}
            onChange={(event) =>
              setValues((current) => ({
                ...current,
                otherDeduction: event.target.value,
              }))
            }
            disabled={loading}
          />
        </div>
        <DateField
          label="Hạn thanh toán công nợ"
          value={values.debtDueDate}
          onChange={(value) =>
            setValues((current) => ({
              ...current,
              debtDueDate: value,
            }))
          }
          disabled={loading}
        />
        <Textarea
          label="Ghi chú"
          value={values.note}
          onChange={(event) =>
            setValues((current) => ({ ...current, note: event.target.value }))
          }
          maxLength={2000}
          disabled={loading}
          placeholder="Ghi chú thỏa thuận quyết toán..."
        />
        {error !== null ? (
          <p className="text-xs text-destructive">{error}</p>
        ) : null}
      </div>
    </Modal>
  );
}
