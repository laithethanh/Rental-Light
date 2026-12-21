import type { GenerateBillsResult } from "@repo/types";
import { formatMoney } from "@repo/formatters";
import { AlertTriangle, CheckCircle2, ChevronLeft, Eye, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Field, Modal, TextField, toast } from "@repo/ui";
import { Select } from "../ui/select";
import { useBillActions } from "../../hooks/use-bills";
import { useHouseBillingContracts } from "../../hooks/use-meter-readings";
import {
  SKIPPED_REASON_LABEL,
} from "../../lib/billing";
import { cn } from "../../lib/cn";
import { getErrorMessage } from "../../lib/errors";

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

export interface GenerateBillsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houseId: number;
  defaultMonth: number;
  defaultYear: number;
  onCreated?: () => void;
}

export function GenerateBillsDialog({
  open,
  onOpenChange,
  houseId,
  defaultMonth,
  defaultYear,
  onCreated,
}: GenerateBillsDialogProps) {
  const [month, setMonth] = useState(defaultMonth);
  const [year, setYear] = useState(String(defaultYear));
  const [scope, setScope] = useState<"all" | "specific">("all");
  const [selectedContractIds, setSelectedContractIds] = useState<number[]>([]);
  const [preview, setPreview] = useState<GenerateBillsResult | null>(null);
  const [created, setCreated] = useState<GenerateBillsResult | null>(null);

  const { generateBills } = useBillActions(houseId);
  const contractsQuery = useHouseBillingContracts(
    open && scope === "specific" ? houseId : null,
  );

  useEffect(() => {
    if (!open) {
      setPreview(null);
      setCreated(null);
      setScope("all");
      setSelectedContractIds([]);
      return;
    }
    setMonth(defaultMonth);
    setYear(String(defaultYear));
  }, [defaultMonth, defaultYear, open]);

  const activeContracts = useMemo(
    () =>
      (contractsQuery.data?.data ?? []).filter(
        (contract) => contract.status === "active",
      ),
    [contractsQuery.data],
  );

  const yearNumber = Number(year);
  const yearValid =
    Number.isInteger(yearNumber) && yearNumber >= 2000 && yearNumber <= 2100;
  const contractScopeInvalid =
    scope === "specific" && selectedContractIds.length === 0;

  const result = created ?? preview;
  const isCreated = created !== null;

  const buildInput = (dryRun: boolean) => ({
    month,
    year: yearNumber,
    dryRun,
    ...(scope === "specific" ? { contractIds: selectedContractIds } : {}),
  });

  const runPreview = () => {
    if (!yearValid || contractScopeInvalid) return;
    generateBills.mutate(buildInput(true), {
      onSuccess: (result) => setPreview(result),
    });
  };

  const runCreate = () => {
    if (!yearValid || contractScopeInvalid) return;
    generateBills.mutate(buildInput(false), {
      onSuccess: (result) => {
        toast.success(
          result.skipped.length === 0
            ? `Đã tạo ${result.created.length} hóa đơn nháp.`
            : `Đã tạo ${result.created.length} hóa đơn nháp, bỏ qua ${result.skipped.length}.`,
        );
        onCreated?.();
        setCreated(result);
      },
    });
  };

  const toggleContract = (contractId: number) => {
    setSelectedContractIds((current) =>
      current.includes(contractId)
        ? current.filter((id) => id !== contractId)
        : [...current, contractId],
    );
  };

  const footer =
    result === null ? (
      <>
        <Button variant="ghost" onClick={() => onOpenChange(false)}>
          Hủy
        </Button>
        <Button
          loading={generateBills.isPending}
          disabled={!yearValid || contractScopeInvalid}
          leftIcon={<Eye className="size-4" strokeWidth={1.9} aria-hidden />}
          onClick={runPreview}
        >
          Xem trước
        </Button>
      </>
    ) : isCreated ? (
      <Button onClick={() => onOpenChange(false)}>Xem danh sách nháp</Button>
    ) : (
      <>
        <Button
          variant="ghost"
          leftIcon={<ChevronLeft className="size-4" strokeWidth={1.9} aria-hidden />}
          onClick={() => setPreview(null)}
        >
          Quay lại
        </Button>
        <Button
          loading={generateBills.isPending}
          disabled={result.created.length === 0}
          leftIcon={
            <Sparkles className="size-4" strokeWidth={1.9} aria-hidden />
          }
          onClick={runCreate}
        >
          Tạo {result.created.length} hóa đơn nháp
        </Button>
      </>
    );

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Tạo hóa đơn tháng"
      description={
        result === null
          ? "Tạo hóa đơn nháp hàng loạt cho các hợp đồng đang hiệu lực. Hóa đơn nháp chưa gửi cho người thuê."
          : isCreated
            ? "Hóa đơn nháp đã được tạo. Mở danh sách để kiểm tra và phát hành."
            : "Kiểm tra kết quả xem trước trước khi tạo hóa đơn nháp."
      }
      size="lg"
      footer={footer}
    >
      {result === null ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Tháng"
              required
              value={month}
              onChange={(event) => setMonth(Number(event.target.value))}
            >
              {MONTHS.map((value) => (
                <option key={value} value={value}>
                  Tháng {value}
                </option>
              ))}
            </Select>
            <Field
              label="Năm"
              required
              error={
                yearValid ? undefined : "Năm phải nằm trong khoảng 2000 - 2100."
              }
            >
              <TextField
                type="number"
                inputMode="numeric"
                min={2000}
                max={2100}
                value={year}
                onChange={(event) => setYear(event.target.value)}
              />
            </Field>
          </div>

          <Field label="Phạm vi">
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  {
                    value: "all",
                    title: "Tất cả hợp đồng",
                    hint: "Mọi hợp đồng đang hiệu lực trong kỳ.",
                  },
                  {
                    value: "specific",
                    title: "Chỉ định hợp đồng",
                    hint: "Chọn từng phòng cần tạo hóa đơn.",
                  },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setScope(option.value)}
                  className={cn(
                    "rounded-xl border p-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    scope === option.value
                      ? "border-primary bg-primary/5"
                      : "border-border bg-card hover:bg-muted/40",
                  )}
                >
                  <p className="text-sm font-semibold text-foreground">
                    {option.title}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {option.hint}
                  </p>
                </button>
              ))}
            </div>
          </Field>

          {scope === "specific" ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-foreground">
                  Hợp đồng đang hiệu lực
                </p>
                <p className="text-xs text-muted-foreground">
                  Đã chọn {selectedContractIds.length}
                </p>
              </div>
              {contractsQuery.isLoading ? (
                <p className="text-sm text-muted-foreground">Đang tải...</p>
              ) : contractsQuery.isError ? (
                <p className="text-sm text-destructive">
                  {getErrorMessage(
                    contractsQuery.error,
                    "Không tải được danh sách hợp đồng để tạo hóa đơn. Vui lòng thử lại.",
                  )}
                </p>
              ) : activeContracts.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Không có hợp đồng đang hiệu lực.
                </p>
              ) : (
                <ul className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-border p-1.5">
                  {activeContracts.map((contract) => (
                    <li key={contract.id}>
                      <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-muted/60">
                        <input
                          type="checkbox"
                          className="size-4 accent-primary"
                          checked={selectedContractIds.includes(contract.id)}
                          onChange={() => toggleContract(contract.id)}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-foreground">
                            Phòng {contract.room.roomNumber} ·{" "}
                            {contract.tenant.fullName}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {contract.contractCode}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              {contractScopeInvalid ? (
                <p className="text-xs text-destructive">
                  Chọn ít nhất một hợp đồng.
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-status-green-bg bg-status-green-bg/40 p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-status-green-fg">
                <CheckCircle2 className="size-3.5" strokeWidth={2} aria-hidden />
                {isCreated ? "Đã tạo" : "Sẽ tạo"}
              </p>
              <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
                {result.created.length}
              </p>
            </div>
            <div className="rounded-xl border border-status-yellow-bg bg-status-yellow-bg/40 p-3">
              <p className="flex items-center gap-1.5 text-xs font-medium text-status-yellow-fg">
                <AlertTriangle className="size-3.5" strokeWidth={2} aria-hidden />
                Bỏ qua
              </p>
              <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">
                {result.skipped.length}
              </p>
            </div>
          </div>

          {result.created.length > 0 ? (
            <section>
              <h3 className="text-sm font-semibold text-foreground">
                {isCreated ? "Hóa đơn đã tạo" : "Hóa đơn sẽ tạo"}
              </h3>
              <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-border p-1.5 text-sm">
                {result.created.map((bill) => (
                  <li
                    key={`${bill.contractId}-${bill.roomNumber}`}
                    className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5"
                  >
                    <span className="text-foreground">
                      Phòng {bill.roomNumber}
                    </span>
                    <span className="font-semibold text-foreground tabular-nums">
                      {formatMoney(bill.totalAmount)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {result.skipped.length > 0 ? (
            <section>
              <h3 className="text-sm font-semibold text-foreground">Bỏ qua</h3>
              <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto rounded-xl border border-border p-1.5 text-sm">
                {result.skipped.map((bill) => (
                  <li
                    key={`${bill.contractId}-${bill.roomNumber}`}
                    className="rounded-lg px-2 py-1.5"
                  >
                    <span className="font-medium text-foreground">
                      Phòng {bill.roomNumber}
                    </span>
                    <span className="ml-2 text-xs text-muted-foreground">
                      {SKIPPED_REASON_LABEL[bill.reason]}
                    </span>
                    {bill.missingServices !== undefined &&
                    bill.missingServices.length > 0 ? (
                      <p className="mt-0.5 text-xs text-destructive">
                        Thiếu chỉ số: {bill.missingServices.join(", ")}
                      </p>
                    ) : null}
                    {bill.message !== undefined ? (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {bill.message}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </Modal>
  );
}
