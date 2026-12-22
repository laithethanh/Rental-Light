import type { ServiceCalcType } from "./enums";
import type {
  Bill,
  BillDetailResponse,
  BillDetailRow,
  Payment,
} from "./portal";
import type { HouseReceivableItem, HouseReceivables } from "./landlord";

export const READING_TYPES = ["monthly", "move_in", "move_out"] as const;
export type ReadingType = (typeof READING_TYPES)[number];

export const BILL_TYPES = ["monthly", "first", "final", "adhoc"] as const;
export type BillType = (typeof BILL_TYPES)[number];

export const BILL_ITEM_TYPES = [
  "room",
  "service",
  "other",
  "discount",
  "penalty",
  "prorate",
] as const;
export type BillItemType = (typeof BILL_ITEM_TYPES)[number];

export type BillListItem = Bill;
export type BillItem = BillDetailRow;
export type BillDetail = BillDetailResponse;

export interface MeterReading {
  id: number;
  roomId: number;
  roomNumber: string;
  serviceId: number;
  serviceName: string;
  unit: string;
  calcType: ServiceCalcType;
  readingType: ReadingType;
  month: number;
  year: number;
  oldValue: string;
  newValue: string;
  isMeterReset: boolean;
  usageValue: string;
  imageProofMediaId: number | null;
  billId: number | null;
  recordedBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface MeterReadingInput {
  serviceId: number;
  readingType?: ReadingType;
  oldValue: string;
  newValue: string;
  isMeterReset?: boolean;
  imageProofMediaId?: number | null;
}

export interface UpsertRoomReadingsInput {
  month: number;
  year: number;
  readings: MeterReadingInput[];
}

export interface MeterReadingBulkInput {
  month: number;
  year: number;
  readings: Array<MeterReadingInput & { roomId: number }>;
}

export interface GenerateBillsInput {
  month: number;
  year: number;
  dryRun?: boolean;
  contractIds?: number[];
}

export interface GeneratedBill {
  billId?: number;
  billCode?: string;
  contractId: number;
  roomNumber: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  roomAmount: string;
  serviceAmount: string;
  otherAmount: string;
  discountAmount: string;
  lateFee: string;
  totalAmount: string;
}

export type SkippedBillReason =
  | "exists"
  | "no_period"
  | "not_cycle_end"
  | "missing_meter_reading"
  | "error";

export interface SkippedBill {
  contractId: number;
  roomNumber: string;
  reason: SkippedBillReason;
  missingServices?: string[];
  message?: string;
}

export interface GenerateBillsResult {
  dryRun: boolean;
  month: number;
  year: number;
  created: GeneratedBill[];
  skipped: SkippedBill[];
}

export interface IssueBillsInput {
  billIds: number[];
}

export interface IssueBillsSkipped {
  billId: number;
  reason: string;
}

export interface IssueBillsResult {
  issued: number[];
  skipped: IssueBillsSkipped[];
}

export interface UpdateBillInput {
  otherAmount?: string;
  discountAmount?: string;
  dueDate?: string;
  note?: string | null;
}

export interface CancelBillInput {
  reason?: string;
}

export interface AdhocBillItemInput {
  itemType: BillItemType;
  serviceId?: number | null;
  description: string;
  oldValue?: string | null;
  newValue?: string | null;
  quantity?: string;
  unit?: string | null;
  unitPrice: string;
}

export interface CreateAdhocBillInput {
  items: AdhocBillItemInput[];
  periodStart?: string | null;
  periodEnd?: string | null;
  month?: number;
  year?: number;
  dueDate?: string | null;
  note?: string | null;
  issue?: boolean;
}

export type PaymentListItem = Payment;
export type PaymentDetail = Payment;
export type ReceivablesResponse = HouseReceivables;
export type ReceivableItem = HouseReceivableItem;

export interface CashBillPaymentInput {
  amount: string;
  note?: string;
}

export interface HouseCashPaymentInput {
  billId?: number;
  depositId?: number;
}

export interface RejectPaymentInput {
  rejectReason: string;
}
