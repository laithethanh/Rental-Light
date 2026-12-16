import type { DepositStatus } from "./enums";
import type {
  HouseRef,
  MaintenanceRequest,
  RentalRequest,
} from "./portal";

export type HouseListingStatus =
  | "draft"
  | "pending_review"
  | "published"
  | "hidden"
  | "rejected";

export type RoomStatus =
  | "available"
  | "reserved"
  | "partially_rented"
  | "full"
  | "maintenance";

export interface House {
  id: number;
  landlordId: number;
  name: string;
  slug: string;
  address: string;
  wardName: string | null;
  districtName: string | null;
  provinceName: string;
  listingStatus: HouseListingStatus;
  allowDirectPayment: boolean;
  defaultBankAccountId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface Room {
  id: number;
  houseId: number;
  roomNumber: string;
  floor: number | null;
  priceRoom: string;
  depositAmount: string;
  area: string | null;
  maxPeople: number;
  currentPeople: number;
  status: RoomStatus;
  propertyType: string;
  isListed: boolean;
  description: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface HouseRentalRequest extends RentalRequest {
  tenant: {
    id: number;
    fullName: string | null;
    phone: string | null;
  };
}

export interface HouseDeposit {
  id: number;
  depositCode: string;
  amount: string;
  status: DepositStatus;
  expiredAt: string;
  refundAmount: string;
  forfeitedAmount: string;
  refundReason: string | null;
  refundedAt: string | null;
  refundedBy: number | null;
  createdAt: string;
  updatedAt: string;
  room: {
    id: number;
    roomNumber: string;
    houseId: number;
    house: HouseRef;
  };
  tenant: {
    id: number;
    fullName: string | null;
    phone: string | null;
  };
}

export interface HouseMaintenanceRequest extends MaintenanceRequest {
  roomNumber: string;
  houseId: number;
  houseName: string;
  tenantPhone: string | null;
  assigneeName: string | null;
  imageCount: number;
  commentCount: number;
}

export interface HouseReceivableItem {
  contractId: number;
  contractCode: string;
  roomId: number;
  roomNumber: string;
  tenant: {
    id: number | null;
    fullName: string | null;
    phone: string | null;
  };
  billCount: number;
  totalDue: string;
  overdueDue: string;
  overdueDays: number;
}

export interface HouseReceivables {
  houseId: number;
  asOf: string;
  contractCount: number;
  page: number;
  limit: number;
  totalDue: string;
  overdueDue: string;
  items: HouseReceivableItem[];
}
