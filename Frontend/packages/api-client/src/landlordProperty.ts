import type {
  AmenityListItem,
  AssetConditionStatus,
  House,
  HouseDetail,
  HouseImage,
  HouseListingStatus,
  HousePropertyType,
  Room,
  RoomAsset,
  RoomDetail,
  RoomImage,
  RoomServiceAssignment,
  RoomStatus,
  Service,
  ServiceCalcType,
  ServicePriceHistoryItem,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface ListLandlordHousesQuery {
  page?: number;
  limit?: number;
  search?: string;
  listingStatus?: HouseListingStatus;
  provinceName?: string;
}

export interface ListHouseRoomsQuery {
  page?: number;
  limit?: number;
  status?: RoomStatus;
  search?: string;
  isListed?: boolean | "true" | "false";
}

export interface ListHouseServicesQuery {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean | "true" | "false";
}

export interface ListAmenitiesQuery {
  page?: number;
  limit?: number;
  search?: string;
}

export interface CreateHouseInput {
  name: string;
  slug: string;
  address: string;
  provinceName: string;
  wardName?: string | null;
  districtName?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  description?: string | null;
  rules?: string | null;
  parkingInfo?: string | null;
  curfewInfo?: string | null;
  propertyType?: HousePropertyType;
}

export type UpdateHouseInput = Partial<CreateHouseInput>;

export interface UpdateHousePaymentSettingsInput {
  allowDirectPayment?: boolean;
  defaultBankAccountId?: number | null;
}

export interface CreateRoomInput {
  roomNumber: string;
  priceRoom: string;
  depositAmount?: string;
  floor?: number | null;
  area?: string | null;
  maxPeople?: number;
  isListed?: boolean;
  description?: string | null;
}

export interface UpdateRoomInput {
  version: number;
  roomNumber?: string;
  priceRoom?: string;
  depositAmount?: string;
  floor?: number | null;
  area?: string | null;
  maxPeople?: number;
  isListed?: boolean;
  description?: string | null;
}

export interface UpdateRoomStatusInput {
  status: "available" | "maintenance";
  version: number;
}

export interface AttachImageInput {
  mediaId: number;
  isPrimary: boolean;
  sortOrder: number;
}

export interface UpdateImageInput {
  isPrimary?: true;
  sortOrder?: number;
}

export interface CreateRoomAssetInput {
  name: string;
  quantity?: number;
  conditionStatus?: AssetConditionStatus;
  note?: string | null;
}

export type UpdateRoomAssetInput = Partial<CreateRoomAssetInput>;

export interface AssignRoomServiceInput {
  serviceId: number;
  quantity?: string;
  customPrice?: string | null;
}

export interface ReplaceRoomServicesInput {
  services: Array<{
    serviceId: number;
    quantity?: string;
    customPrice?: string | null;
  }>;
}

export interface UpdateRoomServiceInput {
  quantity?: string;
  customPrice?: string | null;
}

export interface CreateServiceInput {
  name: string;
  unit: string;
  price: string;
  calcType?: ServiceCalcType;
  effectiveFrom?: string;
}

export interface UpdateServiceInput {
  name?: string;
  unit?: string;
  price?: string;
  calcType?: ServiceCalcType;
  isActive?: boolean;
  effectiveFrom?: string;
}

export interface CreateServicePriceInput {
  price: string;
  effectiveFrom: string;
}

export interface RoomSummaryCounts {
  roomsCount: number;
  servicesCount: number;
}

export const createLandlordPropertyApi = (api: ApiClient) => ({
  listHouses: (query: ListLandlordHousesQuery = {}) =>
    api.paginated<House>({
      method: "GET",
      url: "/landlord/houses",
      params: query,
    }),

  createHouse: async (input: CreateHouseInput): Promise<House> => {
    const response = await api.post<{ house: House }>(
      "/landlord/houses",
      input,
    );
    return response.house;
  },

  getHouse: (houseId: number) =>
    api.get<HouseDetail>(`/landlord/houses/${houseId}`),

  updateHouse: async (
    houseId: number,
    input: UpdateHouseInput,
  ): Promise<House> => {
    const response = await api.patch<{ house: House }>(
      `/landlord/houses/${houseId}`,
      input,
    );
    return response.house;
  },

  updatePaymentSettings: async (
    houseId: number,
    input: UpdateHousePaymentSettingsInput,
  ): Promise<House> => {
    const response = await api.patch<{ house: House }>(
      `/landlord/houses/${houseId}/payment-settings`,
      input,
    );
    return response.house;
  },

  deleteHouse: (houseId: number) =>
    api.delete<void>(`/landlord/houses/${houseId}`),

  submitReview: async (houseId: number): Promise<House> => {
    const response = await api.post<{ house: House }>(
      `/landlord/houses/${houseId}/submit-review`,
    );
    return response.house;
  },

  setVisibility: async (
    houseId: number,
    visibility: "published" | "hidden",
  ): Promise<House> => {
    const response = await api.patch<{ house: House }>(
      `/landlord/houses/${houseId}/visibility`,
      { visibility },
    );
    return response.house;
  },

  hideHouse: async (houseId: number): Promise<House> => {
    const response = await api.post<{ house: House }>(
      `/landlord/houses/${houseId}/hide`,
    );
    return response.house;
  },

  unhideHouse: async (houseId: number): Promise<House> => {
    const response = await api.post<{ house: House }>(
      `/landlord/houses/${houseId}/unhide`,
    );
    return response.house;
  },

  addHouseImage: async (
    houseId: number,
    input: AttachImageInput,
  ): Promise<HouseImage> => {
    const response = await api.post<{ image: HouseImage }>(
      `/landlord/houses/${houseId}/images`,
      input,
    );
    return response.image;
  },

  setHousePrimaryImage: (houseId: number, imageId: number) =>
    api.put<void>(
      `/landlord/houses/${houseId}/images/${imageId}/primary`,
    ),

  updateHouseImage: async (
    houseId: number,
    imageId: number,
    input: UpdateImageInput,
  ): Promise<HouseImage> => {
    const response = await api.patch<{ image: HouseImage }>(
      `/landlord/houses/${houseId}/images/${imageId}`,
      input,
    );
    return response.image;
  },

  deleteHouseImage: (houseId: number, imageId: number) =>
    api.delete<void>(`/landlord/houses/${houseId}/images/${imageId}`),

  listHouseAmenities: (houseId: number, query: ListAmenitiesQuery = {}) =>
    api.paginated<AmenityListItem>({
      method: "GET",
      url: `/landlord/houses/${houseId}/amenities`,
      params: query,
    }),

  listRooms: (houseId: number, query: ListHouseRoomsQuery = {}) =>
    api.paginated<Room>({
      method: "GET",
      url: `/landlord/houses/${houseId}/rooms`,
      params: query,
    }),

  createRoom: async (
    houseId: number,
    input: CreateRoomInput,
  ): Promise<Room> => {
    const response = await api.post<{ room: Room }>(
      `/landlord/houses/${houseId}/rooms`,
      input,
    );
    return response.room;
  },

  getRoom: (roomId: number) =>
    api.get<RoomDetail>(`/landlord/rooms/${roomId}`),

  updateRoom: async (
    roomId: number,
    input: UpdateRoomInput,
  ): Promise<Room> => {
    const response = await api.patch<{ room: Room }>(
      `/landlord/rooms/${roomId}`,
      input,
    );
    return response.room;
  },

  updateRoomStatus: async (
    roomId: number,
    input: UpdateRoomStatusInput,
  ): Promise<Room> => {
    const response = await api.patch<{ room: Room }>(
      `/landlord/rooms/${roomId}/status`,
      input,
    );
    return response.room;
  },

  deleteRoom: (roomId: number) =>
    api.delete<void>(`/landlord/rooms/${roomId}`),

  addRoomImage: async (
    roomId: number,
    input: AttachImageInput,
  ): Promise<RoomImage | null> => {
    const response = await api.post<{ images: RoomImage | null }>(
      `/landlord/rooms/${roomId}/images`,
      input,
    );
    return response.images;
  },

  setRoomPrimaryImage: (roomId: number, imageId: number) =>
    api.put<void>(`/landlord/rooms/${roomId}/images/${imageId}/primary`),

  updateRoomImage: async (
    roomId: number,
    imageId: number,
    input: UpdateImageInput,
  ): Promise<RoomImage> => {
    const response = await api.patch<{ image: RoomImage }>(
      `/landlord/rooms/${roomId}/images/${imageId}`,
      input,
    );
    return response.image;
  },

  deleteRoomImage: (roomId: number, imageId: number) =>
    api.delete<void>(`/landlord/rooms/${roomId}/images/${imageId}`),

  replaceRoomAmenities: async (
    roomId: number,
    amenityIds: number[],
  ): Promise<AmenityListItem[]> => {
    const response = await api.put<{ amenities: AmenityListItem[] }>(
      `/landlord/rooms/${roomId}/amenities`,
      { amenityIds },
    );
    return response.amenities;
  },

  listRoomAssets: async (roomId: number): Promise<RoomAsset[]> => {
    const response = await api.get<{ assets: RoomAsset[] }>(
      `/landlord/rooms/${roomId}/assets`,
    );
    return response.assets;
  },

  createRoomAsset: async (
    roomId: number,
    input: CreateRoomAssetInput,
  ): Promise<RoomAsset> => {
    const response = await api.post<{ asset: RoomAsset }>(
      `/landlord/rooms/${roomId}/assets`,
      input,
    );
    return response.asset;
  },

  updateRoomAsset: async (
    roomId: number,
    assetId: number,
    input: UpdateRoomAssetInput,
  ): Promise<RoomAsset> => {
    const response = await api.patch<{ asset: RoomAsset }>(
      `/landlord/rooms/${roomId}/assets/${assetId}`,
      input,
    );
    return response.asset;
  },

  deleteRoomAsset: (roomId: number, assetId: number) =>
    api.delete<void>(`/landlord/rooms/${roomId}/assets/${assetId}`),

  listRoomServices: async (
    roomId: number,
  ): Promise<RoomServiceAssignment[]> => {
    const response = await api.get<{ services: RoomServiceAssignment[] }>(
      `/landlord/rooms/${roomId}/services`,
    );
    return response.services;
  },

  assignRoomService: async (
    roomId: number,
    input: AssignRoomServiceInput,
  ): Promise<RoomServiceAssignment> => {
    const response = await api.post<{ service: RoomServiceAssignment }>(
      `/landlord/rooms/${roomId}/services`,
      input,
    );
    return response.service;
  },

  replaceRoomServices: async (
    roomId: number,
    input: ReplaceRoomServicesInput,
  ): Promise<RoomServiceAssignment[]> => {
    const response = await api.put<{ services: RoomServiceAssignment[] }>(
      `/landlord/rooms/${roomId}/services`,
      input,
    );
    return response.services;
  },

  updateRoomService: async (
    roomId: number,
    serviceId: number,
    input: UpdateRoomServiceInput,
  ): Promise<RoomServiceAssignment> => {
    const response = await api.patch<{ service: RoomServiceAssignment }>(
      `/landlord/rooms/${roomId}/services/${serviceId}`,
      input,
    );
    return response.service;
  },

  removeRoomService: (roomId: number, serviceId: number) =>
    api.delete<void>(`/landlord/rooms/${roomId}/services/${serviceId}`),

  listServices: (houseId: number, query: ListHouseServicesQuery = {}) =>
    api.paginated<Service>({
      method: "GET",
      url: `/landlord/houses/${houseId}/services`,
      params: query,
    }),

  createService: async (
    houseId: number,
    input: CreateServiceInput,
  ): Promise<Service> => {
    const response = await api.post<{ service: Service }>(
      `/landlord/houses/${houseId}/services`,
      input,
    );
    return response.service;
  },

  getService: async (serviceId: number): Promise<Service> => {
    const response = await api.get<{ service: Service }>(
      `/landlord/services/${serviceId}`,
    );
    return response.service;
  },

  updateService: async (
    serviceId: number,
    input: UpdateServiceInput,
  ): Promise<Service> => {
    const response = await api.patch<{ service: Service }>(
      `/landlord/services/${serviceId}`,
      input,
    );
    return response.service;
  },

  deleteService: (serviceId: number) =>
    api.delete<void>(`/landlord/services/${serviceId}`),

  listServicePriceHistory: async (
    serviceId: number,
  ): Promise<ServicePriceHistoryItem[]> => {
    const response = await api.get<{ history: ServicePriceHistoryItem[] }>(
      `/landlord/services/${serviceId}/price-history`,
    );
    return response.history;
  },

  addServicePrice: async (
    serviceId: number,
    input: CreateServicePriceInput,
  ): Promise<Service> => {
    const response = await api.post<{ service: Service }>(
      `/landlord/services/${serviceId}/price-history`,
      input,
    );
    return response.service;
  },
});

export type LandlordPropertyApi = ReturnType<typeof createLandlordPropertyApi>;
