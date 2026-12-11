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
  allowPlatformPayment: boolean;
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
    allowPlatformPayment: boolean;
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
