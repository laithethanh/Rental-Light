import type { ContractDetail } from "@repo/types";
import { Textarea, TextField } from "@repo/ui";
import { Select } from "../ui/select";
import { CalendarRange, Wallet } from "lucide-react";
import { isMoneyInputValid, multiplyMoney } from "../../lib/money";
import { formatVnd } from "../../lib/format";
import { sanitizeMoneyInput, toMoneyInput } from "../../lib/property";
import type { Room } from "@repo/types";

export interface ContractTermsValues {
  startDate: string;
  endDate: string;
  monthlyRent: string;
  depositAmount: string;
  paymentCycle: string;
  paymentDueDay: string;
  noticeDays: string;
  note: string;
}

export type ContractTermsErrors = Partial<Record<keyof ContractTermsValues, string>>;

export const emptyTerms = (room?: Room | null): ContractTermsValues => ({
  startDate: new Date().toISOString().slice(0, 10),
  endDate: "",
  monthlyRent: room === undefined || room === null ? "" : toMoneyInput(room.priceRoom),
  depositAmount:
    room === undefined || room === null ? "" : toMoneyInput(room.depositAmount),
  paymentCycle: "1",
  paymentDueDay: "5",
  noticeDays: "30",
  note: "",
});

export const termsFromContract = (
  contract: ContractDetail,
): ContractTermsValues => ({
  startDate: contract.startDate.slice(0, 10),
  endDate: contract.endDate?.slice(0, 10) ?? "",
  monthlyRent: toMoneyInput(contract.monthlyRent),
  depositAmount: toMoneyInput(contract.depositAmount),
  paymentCycle: String(contract.paymentCycle),
  paymentDueDay: String(contract.paymentDueDay),
  noticeDays: String(contract.noticeDays),
  note: contract.note ?? "",
});

const isDate = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value);

export const validateTerms = (
  values: ContractTermsValues,
): ContractTermsErrors => {
  const errors: ContractTermsErrors = {};

  if (!isDate(values.startDate)) errors.startDate = "Chọn ngày bắt đầu.";
  if (values.endDate !== "") {
    if (!isDate(values.endDate)) {
      errors.endDate = "Ngày kết thúc không hợp lệ.";
    } else if (isDate(values.startDate) && values.endDate <= values.startDate) {
      errors.endDate = "Ngày kết thúc phải sau ngày bắt đầu.";
    }
  }

  if (!isMoneyInputValid(values.monthlyRent)) {
    errors.monthlyRent = "Nhập giá thuê hợp lệ (lớn hơn 0).";
  }
  if (values.depositAmount.trim() !== "" && !/^\d+(\.\d{1,2})?$/.test(values.depositAmount.trim())) {
    errors.depositAmount = "Tiền cọc phải là số không âm.";
  }

  const cycle = Number(values.paymentCycle);
  if (!Number.isInteger(cycle) || cycle < 1 || cycle > 12) {
    errors.paymentCycle = "Kỳ thanh toán từ 1 đến 12 tháng.";
  }

  const dueDay = Number(values.paymentDueDay);
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 28) {
    errors.paymentDueDay = "Ngày thu tiền từ 1 đến 28.";
  }

  const noticeDays = Number(values.noticeDays);
  if (!Number.isInteger(noticeDays) || noticeDays < 0 || noticeDays > 365) {
    errors.noticeDays = "Số ngày báo trước từ 0 đến 365.";
  }

  if (values.note.length > 2000) {
    errors.note = "Ghi chú tối đa 2000 ký tự.";
  }

  return errors;
};

export const termsPayload = (values: ContractTermsValues) => ({
  startDate: values.startDate,
  endDate: values.endDate === "" ? null : values.endDate,
  monthlyRent: values.monthlyRent,
  depositAmount:
    values.depositAmount.trim() === "" ? undefined : values.depositAmount,
  paymentCycle: Number(values.paymentCycle),
  paymentDueDay: Number(values.paymentDueDay),
  noticeDays: Number(values.noticeDays),
  note: values.note.trim() === "" ? null : values.note.trim(),
});

export interface ContractTermsFieldsProps {
  values: ContractTermsValues;
  errors?: ContractTermsErrors;
  onChange: <K extends keyof ContractTermsValues>(
    key: K,
    value: ContractTermsValues[K],
  ) => void;
  disabled?: boolean;
}

export function ContractTermsFields({
  values,
  errors = {},
  onChange,
  disabled = false,
}: ContractTermsFieldsProps) {
  const cycle = Number(values.paymentCycle) || 1;
  const rent = Number(values.monthlyRent) || 0;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Ngày bắt đầu"
          type="date"
          value={values.startDate}
          onChange={(event) => onChange("startDate", event.target.value)}
          error={errors.startDate}
          required
          disabled={disabled}
        />
        <TextField
          label="Ngày kết thúc"
          type="date"
          value={values.endDate}
          onChange={(event) => onChange("endDate", event.target.value)}
          error={errors.endDate}
          hint="Để trống nếu hợp đồng không thời hạn."
          disabled={disabled}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Giá thuê mỗi tháng"
          inputMode="numeric"
          value={values.monthlyRent}
          onChange={(event) =>
            onChange("monthlyRent", sanitizeMoneyInput(event.target.value))
          }
          error={errors.monthlyRent}
          required
          disabled={disabled}
          leftIcon={<Wallet />}
          hint={rent > 0 ? `≈ ${formatVnd(rent)} / tháng` : undefined}
        />
        <TextField
          label="Tiền cọc"
          inputMode="numeric"
          value={values.depositAmount}
          onChange={(event) =>
            onChange("depositAmount", sanitizeMoneyInput(event.target.value))
          }
          error={errors.depositAmount}
          disabled={disabled}
          hint={
            values.depositAmount.trim() !== ""
              ? formatVnd(values.depositAmount)
              : "Mặc định theo giá phòng."
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Select
          label="Kỳ thanh toán"
          value={values.paymentCycle}
          onChange={(event) => onChange("paymentCycle", event.target.value)}
          error={errors.paymentCycle}
          disabled={disabled}
        >
          {[1, 2, 3, 6, 12].map((month) => (
            <option key={month} value={String(month)}>
              {month} tháng
            </option>
          ))}
        </Select>
        <TextField
          label="Ngày thu tiền"
          type="number"
          min={1}
          max={28}
          value={values.paymentDueDay}
          onChange={(event) => onChange("paymentDueDay", event.target.value)}
          error={errors.paymentDueDay}
          disabled={disabled}
          hint="Ngày trong tháng (1–28)."
        />
        <TextField
          label="Báo trước khi hết hạn"
          type="number"
          min={0}
          max={365}
          value={values.noticeDays}
          onChange={(event) => onChange("noticeDays", event.target.value)}
          error={errors.noticeDays}
          disabled={disabled}
          hint="Số ngày."
        />
      </div>

      <div className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2.5 text-xs text-muted-foreground">
        <CalendarRange className="size-4 shrink-0" strokeWidth={1.9} aria-hidden />
        <span>
          Mỗi kỳ thu{" "}
          <strong className="font-semibold text-foreground">
            {formatVnd(multiplyMoney(values.monthlyRent, cycle))}
          </strong>{" "}
          vào ngày {values.paymentDueDay || "—"} hằng tháng.
        </span>
      </div>

      <Textarea
        label="Ghi chú hợp đồng"
        value={values.note}
        onChange={(event) => onChange("note", event.target.value)}
        error={errors.note}
        rows={3}
        maxLength={2000}
        placeholder="Thoả thuận thêm về nội quy, tài sản, phí phát sinh..."
        disabled={disabled}
        optional
      />
    </div>
  );
}
