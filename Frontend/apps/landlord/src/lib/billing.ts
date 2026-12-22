import type {
  BillDetailRow,
  BillItemType,
  BillStatus,
  BillType,
  ReadingType,
  SkippedBillReason,
} from "@repo/types";
import type { MoneyTone } from "../components/ui/money-text";
import { formatDecimal } from "@repo/formatters";
import { absoluteMoney, compareMoney, subMoney, sumMoney } from "./money";

export const READING_TYPE_LABEL: Record<ReadingType, string> = {
  monthly: "Ghi tháng",
  move_in: "Vào ở",
  move_out: "Ra đi",
};

export const BILL_TYPE_LABEL: Record<BillType, string> = {
  monthly: "Hóa đơn tháng",
  first: "Hóa đơn kỳ đầu",
  final: "Hóa đơn kết thúc",
  adhoc: "Hóa đơn phát sinh",
};

export const BILL_ITEM_TYPE_LABEL: Record<BillItemType, string> = {
  room: "Tiền phòng",
  service: "Dịch vụ",
  other: "Khác",
  discount: "Giảm trừ",
  penalty: "Phạt",
  prorate: "Tiền phòng theo ngày",
};

export const BILL_ITEM_TYPE_HINT: Partial<Record<BillItemType, string>> = {
  prorate: "Tính theo số ngày ở thực tế trong kỳ.",
  discount: "Khoản giảm trừ được trừ khỏi tổng hóa đơn.",
  penalty: "Khoản phạt cộng vào tổng hóa đơn.",
};

export const SKIPPED_REASON_LABEL: Record<SkippedBillReason, string> = {
  exists: "Đã có hóa đơn cho kỳ này",
  no_period: "Không có kỳ thuê hợp lệ",
  not_cycle_end: "Chưa đến kỳ thanh toán theo chu kỳ",
  missing_meter_reading: "Thiếu chỉ số điện/nước",
  error: "Lỗi khi tạo hóa đơn",
};

export const BILL_STATUS_TABS: ReadonlyArray<{
  value: BillStatus | "all";
  label: string;
}> = [
  { value: "all", label: "Tất cả" },
  { value: "draft", label: "Nháp" },
  { value: "unpaid", label: "Chưa thanh toán" },
  { value: "partial", label: "Thanh toán một phần" },
  { value: "paid", label: "Đã thanh toán" },
  { value: "overdue", label: "Quá hạn" },
  { value: "canceled", label: "Đã hủy" },
];

export const BILL_TONE: Record<BillStatus, MoneyTone> = {
  draft: "neutral",
  unpaid: "outstanding",
  partial: "outstanding",
  overdue: "overdue",
  paid: "received",
  canceled: "neutral",
};

const METER_INPUT_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;

export const sanitizeMeterInput = (value: string): string => {
  const cleaned = value.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const [integerPart = "", ...fractionParts] = cleaned.split(".");
  const integer = integerPart.slice(0, 10);
  const fraction = fractionParts.join("").slice(0, 2);

  if (integer === "" && fraction === "") return "";
  if (fraction === "") {
    return cleaned.includes(".") ? `${integer}.` : integer;
  }
  return `${integer}.${fraction}`;
};

export const isMeterInputValid = (value: string): boolean =>
  value.trim() !== "" && METER_INPUT_PATTERN.test(value.trim());

export const formatMeterValue = (
  value: string | number | null | undefined,
): string => formatDecimal(value, 2);

export const computeUsage = (
  oldValue: string,
  newValue: string,
  isMeterReset: boolean,
): string | null => {
  if (!isMeterInputValid(oldValue) || !isMeterInputValid(newValue)) return null;

  if (isMeterReset) return newValue;
  if (compareMoney(newValue, oldValue) < 0) return null;

  return subMoney(newValue, oldValue);
};

export const billRemaining = (total: string, paid: string): string =>
  subMoney(total, paid);

export const billPeriodLabel = (month: number, year: number): string =>
  `Tháng ${month}/${year}`;

export const billItemSortOrder: Record<string, number> = {
  room: 0,
  prorate: 1,
  service: 2,
  other: 3,
  penalty: 4,
  discount: 5,
};

export interface BillAmountSummary {
  roomAmount: string;
  serviceAmount: string;
  otherAmount: string;
  discountAmount: string;
  lateFee: string;
  totalAmount: string;
}

export const summarizeBillDetails = (
  details: readonly BillDetailRow[],
): BillAmountSummary | null => {
  if (details.length === 0) return null;
  const byType = (type: BillItemType): string =>
    sumMoney(
      details
        .filter((item) => item.itemType === type)
        .map((item) => item.subTotal),
    );
  const roomAmount = sumMoney([byType("room"), byType("prorate")]);
  const serviceAmount = byType("service");
  const otherAmount = absoluteMoney(byType("other"));
  const discountAmount = absoluteMoney(byType("discount"));
  const lateFee = absoluteMoney(byType("penalty"));
  return {
    roomAmount,
    serviceAmount,
    otherAmount,
    discountAmount,
    lateFee,
    totalAmount: sumMoney([
      roomAmount,
      serviceAmount,
      otherAmount,
      lateFee,
      `-${discountAmount}`,
    ]),
  };
};
