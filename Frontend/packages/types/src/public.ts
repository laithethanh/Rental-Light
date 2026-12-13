export interface LocationSummary {
  provinceName: string;
  districtName: string | null;
  wardName: string | null;
}

export interface PublicLocation extends LocationSummary {
  address: string | null;
  latitude: string | null;
  longitude: string | null;
}

export interface LandlordPublic {
  name: string;
  phone: string | null;
}

export interface HouseCard {
  id: number;
  slug: string;
  name: string;
  location: LocationSummary;
  minPrice: string;
  availableRoomCount: number;
  primaryImageUrl: string | null;
  allowDirectPayment: boolean;
}

export interface HouseSearchResult {
  items: HouseCard[];
  nextCursor: string | null;
}

export interface PublicImage {
  id: number;
  mediaId: number;
  isPrimary: boolean;
  sortOrder: number;
  url: string | null;
}

export interface AmenitySummary {
  id: number;
  name: string;
  icon: string | null;
}

export interface ServiceSummary {
  id: number;
  name: string;
  unit: string;
  price: string;
  calcType: string;
  quantity: string;
  customPrice: string;
}

export interface RoomSummary {
  id: number;
  roomNumber: string;
  floor: number;
  priceRoom: string;
  depositAmount: string;
  area: string;
  maxPeople: number;
  currentPeople: number;
  status: string;
  description: string | null;
  primaryImageUrl: string | null;
}

export interface HouseDetail {
  house: {
    id: number;
    slug: string;
    name: string;
    description: string | null;
    rules: string | null;
    parkingInfo: string | null;
    curfewInfo: string | null;
    location: PublicLocation;
    landlord: LandlordPublic;
    allowDirectPayment: boolean;
  };
  images: PublicImage[];
  rooms: RoomSummary[];
  services: ServiceSummary[];
  locked: boolean;
}

export interface RoomDetail {
  room: {
    id: number;
    roomNumber: string;
    floor: number;
    priceRoom: string;
    depositAmount: string;
    area: string;
    maxPeople: number;
    currentPeople: number;
    status: string;
    description: string | null;
  };
  house: {
    id: number;
    slug: string;
    name: string;
    location: PublicLocation;
    landlord: LandlordPublic;
  };
  images: PublicImage[];
  amenities: AmenitySummary[];
  services: ServiceSummary[];
  locked: boolean;
}

export interface AmenityListItem {
  id: number;
  name: string;
  icon: string | null;
}

export interface PublicSearchQuery {
  cursor?: string;
  limit?: number;
  q?: string;
  provinceName?: string;
  wardName?: string;
  minPrice?: string;
  maxPrice?: string;
  minArea?: string;
  maxArea?: string;
  amenities?: number[];
}

export interface RegionWard {
  name: string;
  latitude: number;
  longitude: number;
}

export interface RegionProvince {
  name: string;
  latitude: number;
  longitude: number;
  wards: RegionWard[];
}

export interface RegionCatalog {
  provinces: RegionProvince[];
}

export type ListingCategory =
  | "phong_tro"
  | "o_ghep"
  | "nha_nguyen_can"
  | "can_ho_chung_cu"
  | "can_ho_mini"
  | "can_ho_dich_vu";

export type ListingTier = "normal" | "vip";

export type ListingStatus =
  | "draft"
  | "pending_payment"
  | "pending_review"
  | "published"
  | "rejected"
  | "expired"
  | "hidden"
  | "canceled";

export interface ListingCard {
  id: number;
  slug: string;
  title: string;
  category: ListingCategory;
  price: string;
  depositAmount: string | null;
  area: string | null;
  location: LocationSummary & { address: string };
  tier: ListingTier;
  status: ListingStatus;
  expired: boolean;
  publishedAt: string | null;
  expiresAt: string | null;
  viewCount: number;
  primaryImageUrl: string | null;
}

export interface ListingImage extends PublicImage {}

export interface ListingDetail {
  listing: {
    id: number;
    slug: string;
    title: string;
    category: ListingCategory;
    description: string;
    price: string;
    depositAmount: string | null;
    area: string | null;
    location: PublicLocation;
    contact: { name: string | null; phone: string | null };
    tier: ListingTier;
    status: ListingStatus;
    expired: boolean;
    expiredWarning: string | null;
    publishedAt: string | null;
    expiresAt: string | null;
    viewCount: number;
    isFavorite: boolean;
  };
  images: ListingImage[];
  amenities: AmenitySummary[];
}

export interface ListingPackage {
  id: number;
  code: string;
  name: string;
  tier: ListingTier;
  category: ListingCategory | null;
  durationDays: number;
  price: string;
  isVip: boolean;
  boostPrice: { price: string; durationDays: number } | null;
}

export interface ListingPackageCatalog {
  vatPercent: string;
  packages: ListingPackage[];
}

export type ListingOrderType = "new" | "renew" | "boost";

export interface ListingOrder {
  id: number;
  orderCode: string;
  listingId: number;
  packageId: number;
  tier: ListingTier;
  durationDays: number;
  orderType: ListingOrderType;
  boostDays: number | null;
  amount: string;
  vatPercent: string;
  vatAmount: string;
  totalAmount: string;
  status: "pending" | "success" | "failed" | "canceled";
  provider: "vnpay";
  paidAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface ListingOrderResult {
  order: ListingOrder;
  paymentUrl: string | null;
}

export interface ListingSearchQuery {
  page?: number;
  limit?: number;
  q?: string;
  category?: ListingCategory;
  provinceName?: string;
  wardName?: string;
  minPrice?: string;
  maxPrice?: string;
  minArea?: string;
  maxArea?: string;
  sort?: "newest" | "price_asc" | "price_desc" | "vip";
}

export interface MyListing {
  id: number;
  userId: number;
  houseId: number | null;
  roomId: number | null;
  category: ListingCategory;
  title: string;
  slug: string;
  description: string;
  price: string;
  depositAmount: string | null;
  area: string | null;
  address: string;
  provinceName: string;
  districtName: string | null;
  wardName: string | null;
  contactName: string;
  contactPhone: string;
  status: ListingStatus;
  tier: ListingTier;
  packageId: number | null;
  publishedAt: string | null;
  expiresAt: string | null;
  rejectReason: string | null;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
}
