import type {
  AssetConditionStatus,
  DepositStatus,
  HouseListingStatus,
  HousePropertyType,
  RentalRequestStatus,
  RoomPropertyType,
  RoomStatus,
  ServiceCalcType,
} from "./enums";
import type { AmenityListItem } from "./public";
import type {
  HouseRef,
  MaintenanceRequest,
  RentalRequest,
} from "./portal";

export type {
  AssetConditionStatus,
  HouseListingStatus,
  HousePropertyType,
  RoomPropertyType,
  RoomStatus,
  ServiceCalcType,
} from "./enums";

export interface House {
  id: number;
  landlordId: number;
  name: string;
  slug: string;
  address: string;
  wardName: string | null;
  districtName: string | null;
  provinceName: string;
  latitude: string | null;
  longitude: string | null;
  description: string | null;
  rules: string | null;
  parkingInfo: string | null;
  curfewInfo: string | null;
  propertyType: HousePropertyType;
  listingStatus: HouseListingStatus;
  rejectReason: string | null;
  hiddenByAdmin: boolean;
  hiddenReason: string | null;
  reviewedBy: number | null;
  reviewedAt: string | null;
  viewCount: number;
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
  propertyType: RoomPropertyType;
  isListed: boolean;
  description: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface HouseImage {
  id: number;
  houseId: number;
  mediaId: number;
  isPrimary: boolean;
  sortOrder: number;
  url: string | null;
}

export interface RoomImage {
  id: number;
  roomId: number;
  mediaId: number;
  isPrimary: boolean;
  sortOrder: number;
  url: string | null;
}

export interface RoomAsset {
  id: number;
  roomId: number;
  name: string;
  quantity: number;
  conditionStatus: AssetConditionStatus;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Service {
  id: number;
  houseId: number;
  name: string;
  unit: string;
  price: string;
  calcType: ServiceCalcType;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServicePriceHistoryItem {
  id: number;
  serviceId: number;
  price: string;
  effectiveFrom: string;
  changedBy: number | null;
  createdAt: string;
}

export interface RoomServiceAssignment {
  roomId: number;
  serviceId: number;
  houseId: number;
  quantity: string;
  customPrice: string | null;
  createdAt: string;
  service: Service | null;
}

export interface HousePartySummary {
  id: number;
  fullName: string;
  phone: string | null;
  email: string | null;
}

export interface HouseDetail {
  house: House;
  images: HouseImage[];
  summary: {
    roomsCount: number;
    servicesCount: number;
  };
  landlord?: HousePartySummary | null;
  reviewer?: HousePartySummary | null;
}

export interface RoomDetail {
  room: Room;
  images: RoomImage[];
  amenities: AmenityListItem[];
  assets: RoomAsset[];
  services: RoomServiceAssignment[];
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

export type DepositStatusCounts = Record<
  DepositStatus | "all" | "expiring",
  number
>;

export type RentalRequestStatusCounts = Record<
  RentalRequestStatus | "all",
  number
>;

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
