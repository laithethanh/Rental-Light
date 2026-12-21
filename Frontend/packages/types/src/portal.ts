import type {
  AssetConditionStatus,
  BillStatus,
  ContractStatus,
  DepositStatus,
  MaintenanceCostBearer,
  MaintenancePriority,
  MaintenanceStatus,
  MoveOutRequestStatus,
  NotificationType,
  PaymentMethod,
  PaymentStatus,
  RentalRequestStatus,
  RoomStatus,
  SettlementStatus,
} from "./enums";
import type { PublicImage } from "./public";

export interface PaginatedItems<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface PublicUser {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  avatar: string | null;
  status: string;
  phoneVerifiedAt: string | null;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoleSummary {
  name: string;
  displayName: string;
  scopeType: "platform" | "self";
}

export interface MeResponse {
  user: PublicUser;
  roles: RoleSummary[];
}

export interface SessionInfo {
  id: number;
  userAgent: string | null;
  ipAddress: string | null;
  absoluteExpiresAt: string;
  lastUsedAt: string | null;
  createdAt: string;
  isCurrent: boolean;
}

export type Gender = "male" | "female" | "other";

export type LandlordKycStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "suspended";

export interface IdentityInfo {
  userId: number;
  idCardNumberMasked: string | null;
  idCardNumberLast3: string | null;
  idCardIssuedDate: string | null;
  idCardIssuedPlace: string | null;
  dateOfBirth: string | null;
  gender: Gender | null;
  hometown: string | null;
  permanentAddress: string | null;
  idCardFrontMediaId: number | null;
  idCardBackMediaId: number | null;
  isComplete: boolean;
}

export interface LandlordProfile {
  userId: number;
  displayName: string | null;
  taxCode: string | null;
  kycStatus: LandlordKycStatus;
  rejectReason: string | null;
  reviewedBy: number | null;
  reviewedAt: string | null;
  commissionPercent: string | null;
  createdAt: string;
  updatedAt: string;
  identity: IdentityInfo;
}

export interface BankAccount {
  id: number;
  bankName: string;
  bankBin: string | null;
  accountNumberMasked: string;
  accountHolder: string;
  qrCodeMediaId: number | null;
  qrCodeUrl: string | null;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SendOtpResult {
  channel: "sms" | "email";
  targetMasked: string;
  expiresIn: number;
  resendAfter: number;
  devCode?: string;
}

export interface HouseRef {
  id: number;
  name: string;
  slug: string;
  address: string;
}

export interface RoomRef {
  id: number;
  roomNumber: string;
  house: HouseRef;
}

export interface RentalRequest {
  id: number;
  room: {
    id: number;
    roomNumber: string;
    priceRoom: string;
    status: RoomStatus;
    depositAmount: string;
    house: HouseRef;
  };
  appointmentDate: string;
  quantityPeople: number;
  expectedMoveInDate: string | null;
  note: string | null;
  status: RentalRequestStatus;
  rejectReason: string | null;
  allowDirectPayment: boolean;
  handledBy: number | null;
  handledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Deposit {
  id: number;
  depositCode: string;
  amount: string;
  status: DepositStatus;
  allowDirectPayment: boolean;
  contractId: number | null;
  expiredAt: string;
  refundAmount: string;
  forfeitedAmount: string;
  refundReason: string | null;
  refundedAt: string | null;
  refundedBy: number | null;
  createdAt: string;
  updatedAt: string;
  activePayment: DepositPayment | null;
  room: {
    id: number;
    roomNumber: string;
    houseId: number;
    house: HouseRef;
  };
  tenant: {
    id: number;
    fullName: string;
    phone: string | null;
  };
}

export interface DepositPayment {
  id: number;
  paymentCode: string;
  amount: string;
  method: PaymentMethod;
  status: PaymentStatus;
  confirmedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
}

export interface DepositRefundTransfer {
  id: number;
  depositId: number;
  amount: string;
  transferMethod: string;
  transferCode: string | null;
  receiverAccount: string | null;
  status: string;
  confirmedBy: number | null;
  confirmedAt: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BankTransferInstruction {
  method: string;
  amount: string;
  transferContent: string;
  bankName: string;
  bankBin: string;
  accountNumber: string;
  accountHolder: string;
  qrImageUrl: string;
}

export interface DepositPaymentInstruction extends BankTransferInstruction {
  expiresAt: string;
}

export interface DepositDetail extends Deposit {
  paymentInstruction: DepositPaymentInstruction | null;
  refundTransfers: DepositRefundTransfer[];
  payments: DepositPayment[];
}

export interface ContractSummary {
  id: number;
  contractCode: string;
  status: ContractStatus;
  startDate: string;
  endDate: string | null;
  monthlyRent: string;
  depositAmount: string;
  paymentCycle: number;
  paymentDueDay: number;
  noticeDays: number;
  signedAt: string | null;
  terminatedAt: string | null;
  terminationReason: string | null;
  contractPdfMediaId: number | null;
  note: string | null;
  createdBy: number;
  renewedFromContractId: number | null;
  createdAt: string;
  updatedAt: string;
  room: RoomRef;
  tenant: { id: number; fullName: string; phone: string | null };
  landlord: { id: number; fullName: string; phone: string };
}

export interface ContractOccupant {
  id: number;
  userId: number | null;
  fullName: string;
  phone: string | null;
  idCardNumber: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  hometown: string | null;
  permanentAddress: string | null;
  idCardFrontMediaId: number | null;
  idCardBackMediaId: number | null;
  isRepresentative: boolean;
  moveInDate: string;
  moveOutDate: string | null;
  residenceStatus: string;
  residenceRegisteredAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContractRentChange {
  id: number;
  newRent: string;
  effectiveFrom: string;
  reason: string | null;
  createdBy: number;
  createdAt: string;
}

export interface HandoverItem {
  id: number;
  roomAssetId: number | null;
  itemName: string;
  conditionStatus: string;
  note: string | null;
  photoMediaId: number | null;
}

export interface HandoverRecord {
  id: number;
  type: string;
  handoverAt: string;
  note: string | null;
  tenantSignedAt: string | null;
  landlordSignedAt: string | null;
  recordedBy: number | null;
  createdAt: string;
  items: HandoverItem[];
}

export interface ContractDetail extends ContractSummary {
  occupants: ContractOccupant[];
  rentChanges: ContractRentChange[];
  handovers: HandoverRecord[];
}

export const HANDOVER_TYPES = ["move_in", "move_out"] as const;
export type HandoverType = (typeof HANDOVER_TYPES)[number];

export const RESIDENCE_STATUSES = [
  "not_registered",
  "registered",
  "expired",
] as const;
export type ResidenceStatus = (typeof RESIDENCE_STATUSES)[number];

export interface ContractOccupantInput {
  userId?: number | null;
  fullName: string;
  phone?: string | null;
  idCardNumber?: string | null;
  dateOfBirth?: string | null;
  gender?: Gender | null;
  hometown?: string | null;
  permanentAddress?: string | null;
  idCardFrontMediaId?: number | null;
  idCardBackMediaId?: number | null;
  moveInDate?: string | null;
  residenceStatus?: ResidenceStatus;
  residenceRegisteredAt?: string | null;
}

export interface CreateContractInput {
  roomId: number;
  tenantPhone: string;
  depositId?: number | null;
  renewedFromContractId?: number | null;
  startDate: string;
  endDate?: string | null;
  monthlyRent?: string;
  depositAmount?: string;
  paymentCycle?: number;
  paymentDueDay?: number;
  noticeDays?: number;
  note?: string | null;
  occupants?: ContractOccupantInput[];
}

export interface UpdateContractInput {
  tenantPhone?: string;
  depositId?: number | null;
  startDate?: string;
  endDate?: string | null;
  monthlyRent?: string;
  depositAmount?: string;
  paymentCycle?: number;
  paymentDueDay?: number;
  noticeDays?: number;
  note?: string | null;
}

export interface UpdateContractOccupantInput {
  fullName?: string;
  phone?: string | null;
  idCardNumber?: string | null;
  dateOfBirth?: string | null;
  gender?: Gender | null;
  hometown?: string | null;
  permanentAddress?: string | null;
  idCardFrontMediaId?: number | null;
  idCardBackMediaId?: number | null;
  moveInDate?: string | null;
  residenceStatus?: ResidenceStatus;
  residenceRegisteredAt?: string | null;
}

export interface MoveOutOccupantInput {
  moveOutDate: string;
  newRepresentativeOccupantId?: number;
}

export interface UpdateOccupantResidenceInput {
  residenceStatus: ResidenceStatus;
  residenceRegisteredAt?: string | null;
}

export interface CreateRentChangeInput {
  newRent: string;
  effectiveFrom: string;
  reason?: string | null;
}

export interface HandoverItemInput {
  roomAssetId?: number | null;
  itemName: string;
  conditionStatus: AssetConditionStatus;
  note?: string | null;
  photoMediaId?: number | null;
}

export interface CreateHandoverInput {
  type: HandoverType;
  handoverAt: string;
  note?: string | null;
  items?: HandoverItemInput[];
}

export interface Bill {
  id: number;
  billCode: string;
  contractId: number;
  contractCode: string;
  landlordId: number;
  billType: string;
  month: number;
  year: number;
  periodStart: string;
  periodEnd: string;
  roomAmount: string;
  serviceAmount: string;
  otherAmount: string;
  discountAmount: string;
  lateFee: string;
  totalAmount: string;
  paidAmount: string;
  status: BillStatus;
  sequenceNumber: number;
  dueDate: string;
  issuedAt: string | null;
  paidAt: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  roomId: number;
  roomNumber: string;
  houseId: number;
  houseName: string;
  houseSlug: string;
  houseAddress: string;
  allowDirectPayment: boolean;
  tenantId: number;
  tenantFullName: string;
  tenantPhone: string | null;
}

export interface BillDetailRow {
  id: number;
  billId: number;
  itemType: string;
  serviceId: number | null;
  serviceName: string | null;
  description: string;
  oldValue: string | null;
  newValue: string | null;
  quantity: string;
  unit: string | null;
  unitPrice: string;
  subTotal: string;
}

export interface BillUsageRow {
  id: number;
  roomId: number;
  serviceId: number;
  serviceName: string;
  unit: string;
  readingType: string;
  month: number;
  year: number;
  oldValue: string;
  newValue: string;
  isMeterReset: boolean;
  usageValue: string;
  imageProofMediaId: number | null;
}

export interface BillPaymentInstruction extends BankTransferInstruction {}

export interface BillDetailResponse {
  bill: Bill;
  details: BillDetailRow[];
  usage: BillUsageRow[];
  paymentInstruction: BillPaymentInstruction | null;
}

export interface PaymentAllocation {
  id: number;
  paymentId?: number;
  billId: number;
  billCode: string;
  billStatus?: BillStatus;
  periodStart?: string;
  periodEnd?: string;
  dueDate?: string;
  amount: string;
  billTotalAmount?: string;
  billPaidAmount?: string;
}

export interface Payment {
  id: number;
  paymentCode: string;
  amount: string;
  status: PaymentStatus;
  method: PaymentMethod;
  transferContent: string | null;
  targetType: "deposit" | "bill";
  depositId: number | null;
  billId: number | null;
  deposit: { id: number; depositCode: string } | null;
  bill: { id: number; billCode: string } | null;
  allocations: PaymentAllocation[];
  room: {
    roomNumber: string;
    houseId: number | null;
    house: HouseRef | null;
  } | null;
  payer: { id: number; fullName: string; phone: string | null };
  landlordId: number;
  receiverBankAccountId: number | null;
  proofImageMediaId: number | null;
  proofImageUrl: string | null;
  confirmedBy?: number | null;
  paidAt: string | null;
  confirmedAt: string | null;
  canceledAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentReceipt {
  paymentCode: string;
  status: PaymentStatus;
  amount: string;
  method: PaymentMethod;
  transferContent: string | null;
  paidAt: string | null;
  confirmedAt: string | null;
  createdAt: string;
  payer: { id: number; fullName: string; phone: string | null };
  room: Payment["room"];
  deposit: Payment["deposit"];
  billId: number | null;
  bill: Payment["bill"];
  allocations: PaymentAllocation[];
}

export interface MaintenanceImage {
  id: number;
  mediaId: number;
  url: string | null;
  createdAt: string;
}

export interface MaintenanceComment {
  id: number;
  userId: number;
  message: string;
  createdAt: string;
  author: { id: number; fullName: string };
}

export interface MaintenanceRequest {
  id: number;
  roomId: number;
  contractId: number | null;
  tenantId: number;
  title: string;
  description: string | null;
  priority: MaintenancePriority;
  status: MaintenanceStatus;
  assignedTo: number | null;
  rejectReason: string | null;
  estimatedCost: string | null;
  actualCost: string | null;
  costBearer: MaintenanceCostBearer;
  chargeBillId: number | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  roomNumber: string;
  houseId: number;
  houseName: string;
  tenantName: string;
  tenantPhone: string | null;
  assigneeName: string | null;
  imageCount: number;
  commentCount: number;
}

export interface MaintenanceRequestDetail extends MaintenanceRequest {
  images: MaintenanceImage[];
  comments: MaintenanceComment[];
}

export interface MoveOutRequest {
  id: number;
  contractId: number;
  requestedBy: number;
  expectedMoveOutDate: string;
  reason: string | null;
  status: MoveOutRequestStatus;
  rejectReason: string | null;
  handledBy: number | null;
  handledAt: string | null;
  createdAt: string;
}

export interface Settlement {
  id: number;
  contractId: number;
  finalBillId: number | null;
  depositHeld: string;
  damageDeduction: string;
  unpaidDeduction: string;
  otherDeduction: string;
  refundAmount: string;
  amountDue: string;
  debtDueDate: string | null;
  status: SettlementStatus;
  settledBy: number;
  settledAt: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: number;
  userId: number;
  title: string;
  message: string | null;
  type: NotificationType;
  relatedType: string | null;
  relatedId: number | null;
  channels: string[];
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export type PublicRoomImages = PublicImage[];

export interface UpdateMaintenanceStatusInput {
  status: "processing" | "fixed" | "rejected";
  rejectReason?: string | null;
  estimatedCost?: string | null;
  actualCost?: string | null;
  costBearer?: MaintenanceCostBearer;
}

export interface ChargeMaintenanceToTenantInput {
  amount?: string;
  note?: string | null;
}

export interface AssignMaintenanceRequestInput {
  assignedTo: number;
}

export interface RejectMoveOutRequestInput {
  rejectReason: string;
}

export interface SettlementInput {
  finalBillId?: number | null;
  damageDeduction?: string;
  otherDeduction?: string;
  debtDueDate?: string | null;
  note?: string | null;
}
