export const PAYMENT_REFUND_STATUSES = [
  "pending",
  "processing",
  "success",
  "failed",
  "canceled",
] as const;
export type PaymentRefundStatus = (typeof PAYMENT_REFUND_STATUSES)[number];

export const LANDLORD_PAYOUT_STATUSES = [
  "pending",
  "processing",
  "paid",
  "failed",
  "canceled",
] as const;
export type LandlordPayoutStatus = (typeof LANDLORD_PAYOUT_STATUSES)[number];

export const PAYOUT_RECOVERY_STATUSES = [
  "pending",
  "recovered",
  "failed",
  "canceled",
] as const;
export type PayoutRecoveryStatus = (typeof PAYOUT_RECOVERY_STATUSES)[number];

export type PaymentMethodValue = "cash" | "bank_transfer" | "deposit_offset";

export interface PaymentRefund {
  id: number;
  refundCode: string;
  paymentId: number;
  amount: string;
  reason: string;
  status: PaymentRefundStatus;
  requestedBy: number;
  requester: { id: number; fullName: string | null };
  processedBy: number | null;
  processor: { id: number; fullName: string | null } | null;
  processedAt: string | null;
  completedAt: string | null;
  note: string | null;
  payment: {
    id: number;
    paymentCode: string;
    amount: string;
    status: string;
    method: PaymentMethodValue;
    depositId: number | null;
    billId: number | null;
    payer: { id: number; fullName: string | null; phone: string | null };
    landlord: { id: number; fullName: string | null };
  };
  createdAt: string;
  updatedAt: string;
}

export interface PayoutItem {
  id: number;
  payoutId: number;
  paymentId: number;
  paymentCode: string;
  paymentStatus: string;
  paymentMethod: PaymentMethodValue;
  payer: { id: number; fullName: string | null; phone: string | null };
  amount: string;
  commissionPercent: string;
  commissionAmount: string;
  netAmount: string;
  releasedAt: string | null;
  createdAt: string;
}

export interface PayoutRecoveryItem {
  id: number;
  payoutId: number;
  recoveryId: number;
  amount: string;
  createdAt: string;
  recovery: {
    id: number;
    refundId: number;
    refundCode: string;
    paymentId: number;
    paymentCode: string;
    amount: string;
    recoveredAmount: string;
    status: PayoutRecoveryStatus;
  };
}

export interface LandlordPayout {
  id: number;
  payoutCode: string;
  landlordId: number;
  landlord: { id: number; fullName: string | null; phone: string | null };
  periodStart: string;
  periodEnd: string;
  grossAmount: string;
  commissionAmount: string;
  recoveryDeduction: string;
  netAmount: string;
  status: LandlordPayoutStatus;
  receiverBankAccountId: number | null;
  receiverBankName: string | null;
  receiverBankBin: string | null;
  receiverAccountNumberMasked: string | null;
  receiverAccountHolder: string | null;
  requestedBy: number | null;
  requester: { id: number; fullName: string | null } | null;
  processedBy: number | null;
  processor: { id: number; fullName: string | null } | null;
  paidAt: string | null;
  failedAt: string | null;
  canceledAt: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LandlordPayoutDetail extends LandlordPayout {
  items: PayoutItem[];
  recoveryItems: PayoutRecoveryItem[];
}

export interface PayoutRecovery {
  id: number;
  payoutItemId: number;
  paymentId: number;
  refundId: number;
  landlordId: number;
  landlord: { id: number; fullName: string | null; phone: string | null };
  amount: string;
  recoveredAmount: string;
  status: PayoutRecoveryStatus;
  processedBy: number | null;
  processor: { id: number; fullName: string | null } | null;
  processedAt: string | null;
  note: string | null;
  payment: {
    id: number;
    paymentCode: string;
    amount: string;
    status: string;
    method: PaymentMethodValue;
    payer: { id: number; fullName: string | null; phone: string | null };
  };
  refund: {
    id: number;
    refundCode: string;
    amount: string;
    status: PaymentRefundStatus;
  };
  payout: {
    id: number;
    payoutCode: string;
    status: LandlordPayoutStatus;
    itemAmount: string;
    itemNetAmount: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface CreatePaymentRefundInput {
  paymentId: number;
  reason: string;
  note?: string;
}

export interface CreateLandlordPayoutInput {
  note?: string;
}

export interface UpdateFinanceStatusInput {
  status: string;
  note?: string;
}
