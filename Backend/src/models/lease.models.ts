import { DataTypes } from 'sequelize';
import { GENDERS, type Gender } from './auth.models';
import { ASSET_CONDITION_STATUSES, type AssetConditionStatus } from './property.models';
import {
  defineModel,
  type CreatedAtOnly,
  type CreationOf,
  type Timestamps,
} from './types';

export const RENTAL_REQUEST_STATUSES = [
  'pending',
  'confirmed',
  'rejected',
  'canceled',
  'viewed',
  'no_show',
  'completed',
] as const;
export type RentalRequestStatus = (typeof RENTAL_REQUEST_STATUSES)[number];

export const CONTRACT_STATUSES = [
  'draft',
  'pending_signature',
  'active',
  'finished',
  'terminated',
  'liquidated',
] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const RESIDENCE_STATUSES = ['not_registered', 'registered', 'expired'] as const;
export type ResidenceStatus = (typeof RESIDENCE_STATUSES)[number];

export const HANDOVER_TYPES = ['move_in', 'move_out'] as const;
export type HandoverType = (typeof HANDOVER_TYPES)[number];

export const MOVE_OUT_REQUEST_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'canceled',
  'completed',
] as const;
export type MoveOutRequestStatus = (typeof MOVE_OUT_REQUEST_STATUSES)[number];

export const DEPOSIT_STATUSES = [
  'pending',
  'held',
  'converted',
  'refunded',
  'forfeited',
  'expired',
  'canceled',
] as const;
export type DepositStatus = (typeof DEPOSIT_STATUSES)[number];

export const TRANSFER_METHODS = ['cash', 'bank_transfer'] as const;
export type TransferMethod = (typeof TRANSFER_METHODS)[number];

export const REFUND_TRANSFER_STATUSES = [
  'pending',
  'success',
  'failed',
  'canceled',
] as const;
export type RefundTransferStatus = (typeof REFUND_TRANSFER_STATUSES)[number];

export interface RentalRequestAttributes extends Timestamps {
  id: number;
  userId: number;
  roomId: number;
  appointmentDate: Date;
  quantityPeople: number;
  expectedMoveInDate: string | null;
  note: string | null;
  status: RentalRequestStatus;
  rejectReason: string | null;
  handledBy: number | null;
  handledAt: Date | null;
}

export type RentalRequestCreationAttributes = CreationOf<
  RentalRequestAttributes,
  'id' | 'quantityPeople' | 'status' | 'createdAt' | 'updatedAt'
>;

export const RentalRequest = defineModel<
  RentalRequestAttributes,
  RentalRequestCreationAttributes
>('RentalRequest', 'rental_requests', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  roomId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  appointmentDate: { type: DataTypes.DATE, allowNull: false },
  quantityPeople: {
    type: DataTypes.TINYINT.UNSIGNED,
    allowNull: false,
    defaultValue: 1,
  },
  expectedMoveInDate: { type: DataTypes.DATEONLY, allowNull: true },
  note: { type: DataTypes.TEXT, allowNull: true },
  status: {
    type: DataTypes.ENUM(...RENTAL_REQUEST_STATUSES),
    allowNull: false,
    defaultValue: 'pending',
  },
  rejectReason: { type: DataTypes.STRING(500), allowNull: true },
  handledBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  handledAt: { type: DataTypes.DATE, allowNull: true },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
});

export interface ContractAttributes extends Timestamps {
  id: number;
  contractCode: string;
  roomId: number;
  landlordId: number;
  tenantId: number;
  renewedFromContractId: number | null;
  startDate: string;
  endDate: string | null;
  monthlyRent: string;
  depositAmount: string;
  paymentCycle: number;
  paymentDueDay: number;
  noticeDays: number;
  status: ContractStatus;
  signedAt: Date | null;
  terminatedAt: Date | null;
  terminationReason: string | null;
  contractPdfMediaId: number | null;
  note: string | null;
  createdBy: number | null;
}

export type ContractCreationAttributes = CreationOf<
  ContractAttributes,
  | 'id'
  | 'depositAmount'
  | 'paymentCycle'
  | 'paymentDueDay'
  | 'noticeDays'
  | 'status'
  | 'createdAt'
  | 'updatedAt'
>;

export const Contract = defineModel<ContractAttributes, ContractCreationAttributes>(
  'Contract',
  'contracts',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    contractCode: { type: DataTypes.STRING(30), allowNull: false, unique: true },
    roomId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    landlordId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    tenantId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    renewedFromContractId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    startDate: { type: DataTypes.DATEONLY, allowNull: false },
    endDate: { type: DataTypes.DATEONLY, allowNull: true },
    monthlyRent: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    depositAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    paymentCycle: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      defaultValue: 1,
    },
    paymentDueDay: {
      type: DataTypes.TINYINT.UNSIGNED,
      allowNull: false,
      defaultValue: 5,
    },
    noticeDays: { type: DataTypes.SMALLINT.UNSIGNED, allowNull: false, defaultValue: 30 },
    status: {
      type: DataTypes.ENUM(...CONTRACT_STATUSES),
      allowNull: false,
      defaultValue: 'draft',
    },
    signedAt: { type: DataTypes.DATE, allowNull: true },
    terminatedAt: { type: DataTypes.DATE, allowNull: true },
    terminationReason: { type: DataTypes.STRING(500), allowNull: true },
    contractPdfMediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    note: { type: DataTypes.TEXT, allowNull: true },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface ContractOccupantAttributes extends Timestamps {
  id: number;
  contractId: number;
  userId: number | null;
  fullName: string;
  phone: string | null;
  idCardNumber: string | null;
  dateOfBirth: string | null;
  gender: Gender | null;
  hometown: string | null;
  permanentAddress: string | null;
  idCardFrontMediaId: number | null;
  idCardBackMediaId: number | null;
  isRepresentative: boolean;
  moveInDate: string | null;
  moveOutDate: string | null;
  residenceStatus: ResidenceStatus;
  residenceRegisteredAt: string | null;
}

export type ContractOccupantCreationAttributes = CreationOf<
  ContractOccupantAttributes,
  'id' | 'isRepresentative' | 'residenceStatus' | 'createdAt' | 'updatedAt'
>;

export const ContractOccupant = defineModel<
  ContractOccupantAttributes,
  ContractOccupantCreationAttributes
>('ContractOccupant', 'contract_occupants', {
  id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
  contractId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
  userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  fullName: { type: DataTypes.STRING(255), allowNull: false },
  phone: { type: DataTypes.STRING(20), allowNull: true },
  idCardNumber: { type: DataTypes.STRING(20), allowNull: true },
  dateOfBirth: { type: DataTypes.DATEONLY, allowNull: true },
  gender: { type: DataTypes.ENUM(...GENDERS), allowNull: true },
  hometown: { type: DataTypes.STRING(255), allowNull: true },
  permanentAddress: { type: DataTypes.STRING(500), allowNull: true },
  idCardFrontMediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  idCardBackMediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  isRepresentative: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  moveInDate: { type: DataTypes.DATEONLY, allowNull: true },
  moveOutDate: { type: DataTypes.DATEONLY, allowNull: true },
  residenceStatus: {
    type: DataTypes.ENUM(...RESIDENCE_STATUSES),
    allowNull: false,
    defaultValue: 'not_registered',
  },
  residenceRegisteredAt: { type: DataTypes.DATEONLY, allowNull: true },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
});

export interface ContractRentChangeAttributes extends CreatedAtOnly {
  id: number;
  contractId: number;
  newRent: string;
  effectiveFrom: string;
  reason: string | null;
  createdBy: number | null;
}

export type ContractRentChangeCreationAttributes = CreationOf<
  ContractRentChangeAttributes,
  'id' | 'createdAt'
>;

export const ContractRentChange = defineModel<
  ContractRentChangeAttributes,
  ContractRentChangeCreationAttributes
>(
  'ContractRentChange',
  'contract_rent_changes',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    contractId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    newRent: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    effectiveFrom: { type: DataTypes.DATEONLY, allowNull: false },
    reason: { type: DataTypes.STRING(255), allowNull: true },
    createdBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface HandoverRecordAttributes extends CreatedAtOnly {
  id: number;
  contractId: number;
  type: HandoverType;
  handoverAt: Date;
  note: string | null;
  tenantSignedAt: Date | null;
  landlordSignedAt: Date | null;
  recordedBy: number | null;
}

export type HandoverRecordCreationAttributes = CreationOf<
  HandoverRecordAttributes,
  'id' | 'createdAt'
>;

export const HandoverRecord = defineModel<
  HandoverRecordAttributes,
  HandoverRecordCreationAttributes
>(
  'HandoverRecord',
  'handover_records',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    contractId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    type: { type: DataTypes.ENUM(...HANDOVER_TYPES), allowNull: false },
    handoverAt: { type: DataTypes.DATE, allowNull: false },
    note: { type: DataTypes.TEXT, allowNull: true },
    tenantSignedAt: { type: DataTypes.DATE, allowNull: true },
    landlordSignedAt: { type: DataTypes.DATE, allowNull: true },
    recordedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface HandoverItemAttributes {
  id: number;
  handoverId: number;
  roomAssetId: number | null;
  itemName: string;
  conditionStatus: AssetConditionStatus;
  note: string | null;
  photoMediaId: number | null;
}

export type HandoverItemCreationAttributes = CreationOf<
  HandoverItemAttributes,
  'id' | 'conditionStatus'
>;

export const HandoverItem = defineModel<HandoverItemAttributes, HandoverItemCreationAttributes>(
  'HandoverItem',
  'handover_items',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    handoverId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    roomAssetId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    itemName: { type: DataTypes.STRING(100), allowNull: false },
    conditionStatus: {
      type: DataTypes.ENUM(...ASSET_CONDITION_STATUSES),
      allowNull: false,
      defaultValue: 'good',
    },
    note: { type: DataTypes.STRING(255), allowNull: true },
    photoMediaId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
  },
  { timestamps: false },
);

export interface MoveOutRequestAttributes extends CreatedAtOnly {
  id: number;
  contractId: number;
  requestedBy: number;
  expectedMoveOutDate: string;
  reason: string | null;
  status: MoveOutRequestStatus;
  rejectReason: string | null;
  handledBy: number | null;
  handledAt: Date | null;
}

export type MoveOutRequestCreationAttributes = CreationOf<
  MoveOutRequestAttributes,
  'id' | 'status' | 'createdAt'
>;

export const MoveOutRequest = defineModel<
  MoveOutRequestAttributes,
  MoveOutRequestCreationAttributes
>(
  'MoveOutRequest',
  'move_out_requests',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    contractId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    requestedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    expectedMoveOutDate: { type: DataTypes.DATEONLY, allowNull: false },
    reason: { type: DataTypes.STRING(500), allowNull: true },
    status: {
      type: DataTypes.ENUM(...MOVE_OUT_REQUEST_STATUSES),
      allowNull: false,
      defaultValue: 'pending',
    },
    rejectReason: { type: DataTypes.STRING(500), allowNull: true },
    handledBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    handledAt: { type: DataTypes.DATE, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
  { updatedAt: false },
);

export interface DepositAttributes extends Timestamps {
  id: number;
  depositCode: string;
  userId: number;
  roomId: number;
  rentalRequestId: number | null;
  contractId: number | null;
  amount: string;
  status: DepositStatus;
  expiredAt: Date;
  refundAmount: string;
  forfeitedAmount: string;
  refundReason: string | null;
  refundedAt: Date | null;
  refundedBy: number | null;
}

export type DepositCreationAttributes = CreationOf<
  DepositAttributes,
  'id' | 'status' | 'refundAmount' | 'forfeitedAmount' | 'createdAt' | 'updatedAt'
>;

export const Deposit = defineModel<DepositAttributes, DepositCreationAttributes>(
  'Deposit',
  'deposits',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    depositCode: { type: DataTypes.STRING(30), allowNull: false, unique: true },
    userId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    roomId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    rentalRequestId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    contractId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    status: {
      type: DataTypes.ENUM(...DEPOSIT_STATUSES),
      allowNull: false,
      defaultValue: 'pending',
    },
    expiredAt: { type: DataTypes.DATE, allowNull: false },
    refundAmount: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    forfeitedAmount: {
      type: DataTypes.DECIMAL(15, 2),
      allowNull: false,
      defaultValue: 0,
    },
    refundReason: { type: DataTypes.STRING(500), allowNull: true },
    refundedAt: { type: DataTypes.DATE, allowNull: true },
    refundedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);

export interface DepositRefundTransferAttributes extends Timestamps {
  id: number;
  depositId: number;
  amount: string;
  transferMethod: TransferMethod;
  transferCode: string | null;
  receiverAccount: string | null;
  status: RefundTransferStatus;
  idempotencyKey: string | null;
  confirmedBy: number | null;
  confirmedAt: Date | null;
  note: string | null;
}

export type DepositRefundTransferCreationAttributes = CreationOf<
  DepositRefundTransferAttributes,
  'id' | 'transferMethod' | 'status' | 'idempotencyKey' | 'createdAt' | 'updatedAt'
>;

export const DepositRefundTransfer = defineModel<
  DepositRefundTransferAttributes,
  DepositRefundTransferCreationAttributes
>(
  'DepositRefundTransfer',
  'deposit_refund_transfers',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, primaryKey: true, autoIncrement: true },
    depositId: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    transferMethod: {
      type: DataTypes.ENUM(...TRANSFER_METHODS),
      allowNull: false,
      defaultValue: 'bank_transfer',
    },
    transferCode: { type: DataTypes.STRING(100), allowNull: true },
    receiverAccount: { type: DataTypes.STRING(100), allowNull: true },
    status: {
      type: DataTypes.ENUM(...REFUND_TRANSFER_STATUSES),
      allowNull: false,
      defaultValue: 'pending',
    },
    idempotencyKey: { type: DataTypes.STRING(64), allowNull: true, unique: true },
    confirmedBy: { type: DataTypes.BIGINT.UNSIGNED, allowNull: true },
    confirmedAt: { type: DataTypes.DATE, allowNull: true },
    note: { type: DataTypes.STRING(255), allowNull: true },
    createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    updatedAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
  },
);
