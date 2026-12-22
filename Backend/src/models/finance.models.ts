import { DataTypes } from 'sequelize';
import {
  defineModel,
  type CreatedAtOnly,
  type CreationOf,
  type Timestamps,
} from './types';

export const PAYMENT_REFUND_STATUSES = [
  'pending',
  'processing',
  'success',
  'failed',
  'canceled',
] as const;
export type PaymentRefundStatus = (typeof PAYMENT_REFUND_STATUSES)[number];

export const LANDLORD_PAYOUT_STATUSES = [
  'pending',
  'processing',
  'paid',
  'failed',
  'canceled',
] as const;
export type LandlordPayoutStatus = (typeof LANDLORD_PAYOUT_STATUSES)[number];

export const PAYOUT_RECOVERY_STATUSES = [
  'pending',
  'recovered',
  'failed',
  'canceled',
] as const;
export type PayoutRecoveryStatus = (typeof PAYOUT_RECOVERY_STATUSES)[number];

export interface PaymentRefundAttributes extends Timestamps {
  id: number;
  refundCode: string;
  paymentId: number;
  amount: string;
  reason: string;
  status: PaymentRefundStatus;
  idempotencyKey: string;
  requestedBy: number;
  processedBy: number | null;
  processedAt: Date | null;
  completedAt: Date | null;
  note: string | null;
}

export type PaymentRefundCreationAttributes = CreationOf<
  PaymentRefundAttributes,
  | 'id'
  | 'status'
  | 'processedBy'
  | 'processedAt'
  | 'completedAt'
  | 'note'
  | 'createdAt'
  | 'updatedAt'
>;

export const PaymentRefund = defineModel<
  PaymentRefundAttributes,
  PaymentRefundCreationAttributes
>('PaymentRefund', 'payment_refunds', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  refundCode: { type: DataTypes.STRING(30), allowNull: false, unique: true },
  paymentId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
  reason: { type: DataTypes.STRING(500), allowNull: false },
  status: {
    type: DataTypes.ENUM(...PAYMENT_REFUND_STATUSES),
    allowNull: false,
    defaultValue: 'pending',
  },
  idempotencyKey: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  requestedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  processedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  processedAt: { type: DataTypes.DATE, allowNull: true },
  completedAt: { type: DataTypes.DATE, allowNull: true },
  note: { type: DataTypes.STRING(500), allowNull: true },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
});

export interface LandlordPayoutAttributes extends Timestamps {
  id: number;
  payoutCode: string;
  landlordId: number;
  periodStart: string;
  periodEnd: string;
  grossAmount: string;
  commissionAmount: string;
  recoveryDeduction: string;
  netAmount: string;
  status: LandlordPayoutStatus;
  idempotencyKey: string;
  receiverBankAccountId: number | null;
  receiverBankName: string | null;
  receiverBankBin: string | null;
  receiverAccountNumber: string | null;
  receiverAccountHolder: string | null;
  requestedBy: number | null;
  processedBy: number | null;
  paidAt: Date | null;
  failedAt: Date | null;
  canceledAt: Date | null;
  note: string | null;
}

export type LandlordPayoutCreationAttributes = CreationOf<
  LandlordPayoutAttributes,
  | 'id'
  | 'grossAmount'
  | 'commissionAmount'
  | 'recoveryDeduction'
  | 'netAmount'
  | 'status'
  | 'receiverBankAccountId'
  | 'receiverBankName'
  | 'receiverBankBin'
  | 'receiverAccountNumber'
  | 'receiverAccountHolder'
  | 'requestedBy'
  | 'processedBy'
  | 'paidAt'
  | 'failedAt'
  | 'canceledAt'
  | 'note'
  | 'createdAt'
  | 'updatedAt'
>;

export const LandlordPayout = defineModel<
  LandlordPayoutAttributes,
  LandlordPayoutCreationAttributes
>('LandlordPayout', 'landlord_payouts', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  payoutCode: { type: DataTypes.STRING(30), allowNull: false, unique: true },
  landlordId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  periodStart: { type: DataTypes.DATEONLY, allowNull: false },
  periodEnd: { type: DataTypes.DATEONLY, allowNull: false },
  grossAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
  commissionAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
  recoveryDeduction: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
  netAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
  status: {
    type: DataTypes.ENUM(...LANDLORD_PAYOUT_STATUSES),
    allowNull: false,
    defaultValue: 'pending',
  },
  idempotencyKey: { type: DataTypes.STRING(64), allowNull: false, unique: true },
  receiverBankAccountId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  receiverBankName: { type: DataTypes.STRING(100), allowNull: true },
  receiverBankBin: { type: DataTypes.STRING(10), allowNull: true },
  receiverAccountNumber: { type: DataTypes.STRING(255), allowNull: true },
  receiverAccountHolder: { type: DataTypes.STRING(100), allowNull: true },
  requestedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  processedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  paidAt: { type: DataTypes.DATE, allowNull: true },
  failedAt: { type: DataTypes.DATE, allowNull: true },
  canceledAt: { type: DataTypes.DATE, allowNull: true },
  note: { type: DataTypes.STRING(500), allowNull: true },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
});

export interface PayoutItemAttributes extends CreatedAtOnly {
  id: number;
  payoutId: number;
  paymentId: number;
  amount: string;
  commissionPercent: string;
  commissionAmount: string;
  netAmount: string;
  releasedAt: Date | null;
}

export type PayoutItemCreationAttributes = CreationOf<
  PayoutItemAttributes,
  | 'id'
  | 'commissionPercent'
  | 'commissionAmount'
  | 'releasedAt'
  | 'createdAt'
>;

export const PayoutItem = defineModel<PayoutItemAttributes, PayoutItemCreationAttributes>(
  'PayoutItem',
  'payout_items',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    payoutId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    paymentId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    commissionPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 0 },
    commissionAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    netAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    releasedAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface PayoutRefundRecoveryAttributes extends Timestamps {
  id: number;
  payoutItemId: number;
  paymentId: number;
  refundId: number;
  landlordId: number;
  amount: string;
  recoveredAmount: string;
  status: PayoutRecoveryStatus;
  processedBy: number | null;
  processedAt: Date | null;
  note: string | null;
}

export type PayoutRefundRecoveryCreationAttributes = CreationOf<
  PayoutRefundRecoveryAttributes,
  | 'id'
  | 'recoveredAmount'
  | 'status'
  | 'processedBy'
  | 'processedAt'
  | 'note'
  | 'createdAt'
  | 'updatedAt'
>;

export const PayoutRefundRecovery = defineModel<
  PayoutRefundRecoveryAttributes,
  PayoutRefundRecoveryCreationAttributes
>('PayoutRefundRecovery', 'payout_refund_recoveries', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  payoutItemId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
  paymentId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  refundId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false, unique: true },
  landlordId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
  recoveredAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
  status: {
    type: DataTypes.ENUM(...PAYOUT_RECOVERY_STATUSES),
    allowNull: false,
    defaultValue: 'pending',
  },
  processedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  processedAt: { type: DataTypes.DATE, allowNull: true },
  note: { type: DataTypes.STRING(500), allowNull: true },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
});

export interface PayoutRecoveryItemAttributes extends CreatedAtOnly {
  id: number;
  payoutId: number;
  recoveryId: number;
  amount: string;
}

export type PayoutRecoveryItemCreationAttributes = CreationOf<
  PayoutRecoveryItemAttributes,
  'id' | 'createdAt'
>;

export const PayoutRecoveryItem = defineModel<
  PayoutRecoveryItemAttributes,
  PayoutRecoveryItemCreationAttributes
>(
  'PayoutRecoveryItem',
  'payout_recovery_items',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    payoutId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    recoveryId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);
