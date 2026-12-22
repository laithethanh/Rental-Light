export type SubscriptionStatus = "active" | "warning" | "locked" | "canceled";

export type SubscriptionInvoiceStatus = "pending" | "paid" | "overdue" | "canceled";

export type SubscriptionInvoiceKind = "regular" | "adjustment";

export interface SubscriptionInvoice {
  id: number;
  subscriptionId: number;
  kind: SubscriptionInvoiceKind;
  periodStart: string;
  periodEnd: string;
  roomCount: number;
  pricePerRoom: string;
  amount: string;
  vatPercent: string;
  vatAmount: string;
  totalAmount: string;
  status: SubscriptionInvoiceStatus;
  dueDate: string;
  paidAt: string | null;
  createdAt: string;
}

export interface AdminSubscriptionInvoice extends SubscriptionInvoice {
  house: { id: number; name: string };
  landlord: { id: number; fullName: string; phone: string | null };
}

export interface LandlordSubscription {
  id: number;
  houseId: number;
  landlordId: number;
  pricePerRoom: string;
  roomCount: number;
  monthlyAmount: string;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  nextDueDate: string;
  warnDaysBefore: number;
  graceDays: number;
  lockedAt: string | null;
  invoices?: SubscriptionInvoice[];
}

export interface AdminSubscription extends LandlordSubscription {
  house: { id: number; name: string } | null;
  landlord: { id: number; fullName: string; phone: string | null } | null;
}

export interface SubscriptionPricing {
  pricePerRoom: string;
  vatPercent: string;
  warnDaysBefore: number;
  graceDays: number;
}

export type SubscriptionPaymentStatus =
  | "pending"
  | "success"
  | "failed"
  | "canceled";

export interface SubscriptionPayment {
  id: number;
  paymentCode: string;
  invoiceId: number;
  subscriptionId: number;
  landlordId: number;
  amount: string;
  status: SubscriptionPaymentStatus;
  provider: "vnpay";
  gatewayTxnId: string | null;
  paidAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface SubscriptionPaymentResult {
  payment: SubscriptionPayment;
  paymentUrl: string | null;
}

export interface SubscriptionPaymentReturnResult {
  valid: boolean;
  paymentCode: string | null;
  status: SubscriptionPaymentStatus | null;
  success: boolean;
}
