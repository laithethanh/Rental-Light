import { bankAccountCipher } from '../config/fieldEncryption';
import type {
  LandlordPayoutRow,
  PaymentRefundRow,
  PayoutItemRow,
  PayoutRecoveryItemRow,
  PayoutRecoveryRow,
} from '../repositories/finance.repository';
import { maskBankAccountNumber } from '../utils/bankAccount';
import { formatMoney } from '../utils/money';

const maskStoredAccountNumber = (stored: string | null): string | null => {
  if (stored === null || stored === '') return null;

  const plain = bankAccountCipher.isEncrypted(stored)
    ? bankAccountCipher.decrypt(stored)
    : stored;

  return maskBankAccountNumber(plain);
};

export const serializePaymentRefund = (row: PaymentRefundRow) => ({
  id: row.id,
  refundCode: row.refundCode,
  paymentId: row.paymentId,
  amount: formatMoney(row.amount),
  reason: row.reason,
  status: row.status,
  requestedBy: row.requestedBy,
  requester: {
    id: row.requestedBy,
    fullName: row.requesterName,
  },
  processedBy: row.processedBy,
  processor:
    row.processedBy === null
      ? null
      : { id: row.processedBy, fullName: row.processorName },
  processedAt: row.processedAt,
  completedAt: row.completedAt,
  note: row.note,
  payment: {
    id: row.paymentId,
    paymentCode: row.paymentCode,
    amount: formatMoney(row.paymentAmount),
    status: row.paymentStatus,
    method: row.paymentMethod,
    depositId: row.depositId,
    billId: row.billId,
    payer: {
      id: row.payerId,
      fullName: row.payerName,
      phone: row.payerPhone,
    },
    landlord: {
      id: row.landlordId,
      fullName: row.landlordName,
    },
  },
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export const serializeLandlordPayout = (row: LandlordPayoutRow) => ({
  id: row.id,
  payoutCode: row.payoutCode,
  landlordId: row.landlordId,
  landlord: {
    id: row.landlordId,
    fullName: row.landlordName,
    phone: row.landlordPhone,
  },
  periodStart: row.periodStart,
  periodEnd: row.periodEnd,
  grossAmount: formatMoney(row.grossAmount),
  commissionAmount: formatMoney(row.commissionAmount),
  recoveryDeduction: formatMoney(row.recoveryDeduction),
  netAmount: formatMoney(row.netAmount),
  status: row.status,
  receiverBankAccountId: row.receiverBankAccountId,
  receiverBankName: row.receiverBankName,
  receiverBankBin: row.receiverBankBin,
  receiverAccountNumberMasked: maskStoredAccountNumber(row.receiverAccountNumber),
  receiverAccountHolder: row.receiverAccountHolder,
  requestedBy: row.requestedBy,
  requester:
    row.requestedBy === null
      ? null
      : { id: row.requestedBy, fullName: row.requesterName },
  processedBy: row.processedBy,
  processor:
    row.processedBy === null
      ? null
      : { id: row.processedBy, fullName: row.processorName },
  paidAt: row.paidAt,
  failedAt: row.failedAt,
  canceledAt: row.canceledAt,
  note: row.note,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});

export const serializePayoutItem = (row: PayoutItemRow) => ({
  id: row.id,
  payoutId: row.payoutId,
  paymentId: row.paymentId,
  paymentCode: row.paymentCode,
  paymentStatus: row.paymentStatus,
  paymentMethod: row.paymentMethod,
  payer: {
    id: row.payerId,
    fullName: row.payerName,
    phone: row.payerPhone,
  },
  amount: formatMoney(row.amount),
  commissionPercent: formatMoney(row.commissionPercent),
  commissionAmount: formatMoney(row.commissionAmount),
  netAmount: formatMoney(row.netAmount),
  releasedAt: row.releasedAt,
  createdAt: row.createdAt,
});

export const serializePayoutRecoveryItem = (row: PayoutRecoveryItemRow) => ({
  id: row.id,
  payoutId: row.payoutId,
  recoveryId: row.recoveryId,
  amount: formatMoney(row.amount),
  createdAt: row.createdAt,
  recovery: {
    id: row.recoveryId,
    refundId: row.refundId,
    refundCode: row.refundCode,
    paymentId: row.paymentId,
    paymentCode: row.paymentCode,
    amount: formatMoney(row.recoveryAmount),
    recoveredAmount: formatMoney(row.recoveredAmount),
    status: row.recoveryStatus,
  },
});

export const serializePayoutRecovery = (row: PayoutRecoveryRow) => ({
  id: row.id,
  payoutItemId: row.payoutItemId,
  paymentId: row.paymentId,
  refundId: row.refundId,
  landlordId: row.landlordId,
  landlord: {
    id: row.landlordId,
    fullName: row.landlordName,
    phone: row.landlordPhone,
  },
  amount: formatMoney(row.amount),
  recoveredAmount: formatMoney(row.recoveredAmount),
  status: row.status,
  processedBy: row.processedBy,
  processor:
    row.processedBy === null
      ? null
      : { id: row.processedBy, fullName: row.processorName },
  processedAt: row.processedAt,
  note: row.note,
  payment: {
    id: row.paymentId,
    paymentCode: row.paymentCode,
    amount: formatMoney(row.paymentAmount),
    status: row.paymentStatus,
    method: row.paymentMethod,
    payer: {
      id: row.payerId,
      fullName: row.payerName,
      phone: row.payerPhone,
    },
  },
  refund: {
    id: row.refundId,
    refundCode: row.refundCode,
    amount: formatMoney(row.refundAmount),
    status: row.refundStatus,
  },
  payout: {
    id: row.payoutId,
    payoutCode: row.payoutCode,
    status: row.payoutStatus,
    itemAmount: formatMoney(row.payoutItemAmount),
    itemNetAmount: formatMoney(row.payoutItemNetAmount),
  },
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
});
