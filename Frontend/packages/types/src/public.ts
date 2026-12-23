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

export interface PublicPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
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

export interface AmenityListItem {
  id: number;
  name: string;
  icon: string | null;
}

export interface PublicSearchQuery {
  page?: number;
  limit?: number;
  sort?: "newest" | "price_asc" | "price_desc";
  propertyType?: ListingCategory;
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

export interface ListingRoomSource {
  id: number;
  roomNumber: string;
  floor: number | null;
  status: string;
  maxPeople: number;
  currentPeople: number;
  houseId: number | null;
  houseName: string;
  houseSlug: string;
  allowDirectPayment: boolean;
}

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
  room: ListingRoomSource | null;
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
  amenities?: number[];
  tier?: ListingTier;
  excludeExpired?: boolean;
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
  hiddenByAdmin: boolean;
  hiddenReason: string | null;
  reviewedBy: number | null;
  reviewedAt: string | null;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
  poster?: {
    id: number;
    fullName: string;
    phone: string | null;
    email: string | null;
  } | null;
}

export interface ListingSourceRoom {
  id: number;
  roomNumber: string;
  floor: number | null;
  priceRoom: string;
  depositAmount: string;
  area: string | null;
  maxPeople: number;
  currentPeople: number;
  status: string;
  propertyType: string;
  amenities: AmenityListItem[];
}

export interface ListingSourceHouse {
  id: number;
  slug: string;
  name: string;
  address: string;
  provinceName: string;
  districtName: string | null;
  wardName: string | null;
  latitude: string | null;
  longitude: string | null;
  contactName: string | null;
  contactPhone: string | null;
  rooms: ListingSourceRoom[];
}

export interface MyListingListQuery {
  page?: number;
  limit?: number;
  status?: ListingStatus;
  category?: ListingCategory;
  search?: string;
}

export interface CreateListingInput {
  category: ListingCategory;
  title: string;
  description: string;
  price: string;
  depositAmount?: string;
  area: string;
  address: string;
  provinceName: string;
  districtName?: string;
  wardName?: string;
  latitude?: number;
  longitude?: number;
  contactName: string;
  contactPhone: string;
  houseId?: number;
  roomId?: number;
  amenities?: number[];
  mediaIds?: number[];
}

export interface UpdateListingInput {
  category?: ListingCategory;
  title?: string;
  description?: string;
  price?: string;
  depositAmount?: string | null;
  area?: string | null;
  address?: string;
  provinceName?: string;
  districtName?: string | null;
  wardName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  contactName?: string;
  contactPhone?: string;
  amenities?: number[];
  mediaIds?: number[];
}

export interface CreateListingOrderInput {
  packageId: number;
  type: ListingOrderType;
}
