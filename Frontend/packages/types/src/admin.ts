import type { House, HouseDetail } from "./landlord";
import type {
  Bill,
  BillDetailResponse,
  ContractDetail,
  ContractSummary,
  Deposit,
  DepositDetail,
  MaintenanceRequest,
  MaintenanceRequestDetail,
  Payment,
  SessionInfo,
  Settlement,
} from "./portal";

export interface RoleAssignmentSummary {
  id: number;
  roleId: number;
  roleName: string;
  roleDisplayName: string;
  scopeType: "platform" | "self";
  grantedBy: number | null;
  grantedByName?: string | null;
  grantedAt: string;
  expiresAt: string | null;
}

export interface AdminUserListItem {
  id: number;
  fullName: string;
  phone: string;
  email: string | null;
  avatar: string | null;
  status: "active" | "locked" | string;
  phoneVerifiedAt: string | null;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  roles: RoleAssignmentSummary[];
}

export interface AdminUserDetail {
  user: AdminUserListItem;
  sessions: SessionInfo[];
}

export interface RoleWithPermissions {
  id: number;
  name: string;
  displayName: string;
  description: string | null;
  isSystem: boolean;
  scopeType: "platform" | "self";
  permissions: Array<{
    id: number;
    code: string;
    module: string;
    action: string;
    description: string | null;
    isActive: boolean;
  }>;
}

export interface AdminLandlordListItem {
  userId: number;
  fullName: string;
  phone: string;
  email: string | null;
  status: string;
  phoneVerifiedAt: string | null;
  kycStatus: "pending" | "approved" | "rejected" | "suspended";
  displayName: string | null;
  taxCode: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  rejectReason: string | null;
  identity: {
    idCardNumberMasked: string | null;
    idCardNumberLast3: string | null;
    isComplete: boolean;
    idCardIssuedDate: string | null;
    idCardIssuedPlace: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    hometown: string | null;
    permanentAddress: string | null;
  };
}

export interface AdminLandlordDetail {
  profile: {
    userId: number;
    displayName: string | null;
    taxCode: string | null;
    kycStatus: "pending" | "approved" | "rejected" | "suspended";
    rejectReason: string | null;
    reviewedBy: number | null;
    reviewedAt: string | null;
    commissionPercent: string | null;
    createdAt: string;
    updatedAt: string;
    reviewer?: { id: number; fullName: string } | null;
  };
  user: {
    id: number;
    fullName: string;
    phone: string;
    email: string | null;
    status: string;
    phoneVerifiedAt: string | null;
    createdAt: string;
  };
  identity: {
    idCardNumberMasked: string | null;
    idCardNumberLast3: string | null;
    idCardIssuedDate: string | null;
    idCardIssuedPlace: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    hometown: string | null;
    permanentAddress: string | null;
    isComplete: boolean;
    media: {
      front: { mediaId: number | null; url: string | null; expiresAt: string | null };
      back: { mediaId: number | null; url: string | null; expiresAt: string | null };
    };
  };
}

export interface AdminHouseListItem extends House {
  landlord?: {
    id: number;
    fullName: string;
    phone: string | null;
  } | null;
}

export type AdminHouseDetail = HouseDetail;

export interface AdminReport {
  id: number;
  reporterId: number;
  targetType: "house" | "room" | "review" | "user" | "listing";
  targetId: number;
  reason: "fraud" | "wrong_info" | "inappropriate" | "spam" | "other";
  description: string | null;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  handledBy: number | null;
  handledAt: string | null;
  createdAt: string;
  reporter: { id: number; fullName: string; phone: string; email: string | null } | null;
  handler: { id: number; fullName: string; phone: string; email: string | null } | null;
}

export interface AdminReview {
  id: number;
  houseId: number;
  userId: number;
  contractId: number | null;
  rating: number;
  comment: string | null;
  status: "visible" | "hidden";
  landlordReply: string | null;
  repliedAt: string | null;
  createdAt: string;
  updatedAt: string;
  user: { id: number; fullName: string; phone: string; email: string | null } | null;
  house: { id: number; name: string; slug: string } | null;
}

export interface AdminActivityLog {
  id: number;
  userId: number | null;
  actionType: string;
  entityType: string | null;
  entityId: number | null;
  description: string | null;
  oldData: unknown;
  newData: unknown;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  user: { id: number; fullName: string; phone: string; email: string | null } | null;
}

export interface SystemReport {
  generatedAt: string;
  range: { from: string | null; to: string | null };
  overview: {
    users: { total: number; active: number; locked: number };
    landlords: { pendingApplications: number; approved: number; suspended: number };
    houses: { total: number; published: number; pendingReview: number };
    listings: { published: number; pendingReview: number };
    contracts: { active: number };
    bills: { outstanding: number; overdue: number; outstandingAmount: string };
    reports: { pending: number };
    reviews: { visible: number };
    subscriptionInvoices: { outstanding: number; outstandingAmount: string };
  };
  period: {
    paymentCount: number;
    paymentAmount: string;
    subscriptionPaymentCount: number;
    subscriptionPaymentAmount: string;
    newUsers: number;
  };
}

export interface AdminPaymentListItem extends Payment {
  landlord: {
    id: number;
    fullName: string | null;
    phone: string | null;
  };
}

export type AdminPaymentDetail = AdminPaymentListItem;
export type AdminContractListItem = ContractSummary;
export type AdminContractDetail = ContractDetail;
export type AdminDepositListItem = Deposit;
export type AdminDepositDetail = DepositDetail;
export type AdminMaintenanceListItem = MaintenanceRequest;
export type AdminMaintenanceDetail = MaintenanceRequestDetail;
export type AdminBillListItem = Bill;
export type AdminBillDetail = BillDetailResponse;

export interface AdminSettlementListItem extends Settlement {
  contractCode: string;
  tenantId: number;
  landlordId: number;
  roomNumber: string;
  houseId: number;
  houseName: string;
  tenantName: string;
  tenantPhone: string | null;
  landlordName: string;
  landlordPhone: string | null;
  settlerName: string | null;
}

export type AdminSettlementDetail = AdminSettlementListItem;
