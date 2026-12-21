import type {
  AmenitySummary,
  CreateListingInput,
  CreateListingOrderInput,
  ListingCard,
  ListingDetail,
  ListingOrder,
  ListingOrderResult,
  ListingOrderType,
  ListingPackageCatalog,
  ListingSearchQuery,
  ListingSourceHouse,
  ListingStatus,
  MyListing,
  MyListingListQuery,
  UpdateListingInput,
} from "@repo/types";
import type { ApiClient } from "./client";

export type {
  CreateListingInput,
  CreateListingOrderInput,
  MyListingListQuery,
  UpdateListingInput,
} from "@repo/types";

export interface CreatedListing {
  id: number;
  slug: string;
  title: string;
  status: string;
}

export interface AdminListingQuery {
  page?: number;
  limit?: number;
  status?: ListingStatus;
  category?: string;
  search?: string;
  userId?: number;
}

export interface AdminListingPackage {
  id: number;
  code: string;
  name: string;
  tier: "normal" | "vip";
  category: string | null;
  durationDays: number;
  price: string;
  isActive: boolean;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface UpdateAdminPackageInput {
  name?: string;
  tier?: "normal" | "vip";
  category?: string | null;
  durationDays?: number;
  price?: string;
  isActive?: boolean;
  sortOrder?: number;
}

export interface AdminListingDetail extends MyListing {
  latitude: string | null;
  longitude: string | null;
  boostUntil: string | null;
  images: Array<{
    id: number;
    mediaId: number;
    isPrimary: boolean;
    sortOrder: number;
    url: string | null;
  }>;
  amenities: AmenitySummary[];
  orders: ListingOrder[];
  poster: {
    id: number;
    fullName: string;
    phone: string | null;
    email: string | null;
  } | null;
  house: { id: number; name: string; slug: string } | null;
  room: { id: number; roomNumber: string } | null;
  reviewer: { id: number; fullName: string } | null;
  package: { id: number; code: string; name: string; tier: string } | null;
}

export interface AdminListingOrder extends ListingOrder {
  userId: number;
  listing: { id: number; title: string; slug: string; status: string } | null;
  package: { id: number; code: string; name: string; tier: string } | null;
  buyer: {
    id: number;
    fullName: string;
    phone: string | null;
    email: string | null;
  } | null;
}

export interface AdminListingOrderQuery {
  page?: number;
  limit?: number;
  status?: ListingOrder["status"];
  orderType?: ListingOrderType;
  listingId?: number;
  userId?: number;
  search?: string;
}

export interface AdminBoostPrice {
  packageId: number;
  packageCode: string;
  packageName: string;
  tier: "normal" | "vip";
  price: string | null;
  durationDays: number;
  isActive: boolean;
}

export interface UpdateBoostPriceInput {
  price: string;
  durationDays?: number;
  isActive?: boolean;
}

export interface ListingPaymentResult {
  valid: boolean;
  orderCode: string | null;
  status: string | null;
  success: boolean;
}

export const createListingApi = (api: ApiClient) => ({
  listMine: (query: MyListingListQuery = {}) =>
    api.paginated<MyListing>({
      method: "GET",
      url: "/listings/mine",
      params: query,
    }),
  listMyListings: (query: MyListingListQuery = {}) =>
    api.paginated<MyListing>({
      method: "GET",
      url: "/listings/mine",
      params: query,
    }),
  search: (query: ListingSearchQuery = {}) =>
    api.paginated<ListingDetail["listing"]>({
      method: "GET",
      url: "/public/listings",
      params: query,
    }),
  get: async (slug: string): Promise<ListingDetail> => {
    const response = await api.get<ListingDetail>(
      `/public/listings/${encodeURIComponent(slug)}`,
    );

    return response;
  },
  listFavorites: () =>
    api.get<{ listings: ListingCard[] }>("/me/listing-favorites"),
  listSources: () =>
    api.get<{ houses: ListingSourceHouse[] }>("/me/listing-sources"),
  listMyListingSources: () =>
    api.get<{ houses: ListingSourceHouse[] }>("/me/listing-sources"),
  getAdminDetail: async (listingId: number): Promise<AdminListingDetail> => {
    const response = await api.get<{ listing: AdminListingDetail }>(
      `/listings/${listingId}`,
    );

    return response.listing;
  },
  getOwn: async (listingId: number): Promise<AdminListingDetail> => {
    const response = await api.get<{ listing: AdminListingDetail }>(
      `/listings/${listingId}`,
    );

    return response.listing;
  },
  getMyListing: async (listingId: number): Promise<AdminListingDetail> => {
    const response = await api.get<{ listing: AdminListingDetail }>(
      `/listings/${listingId}`,
    );

    return response.listing;
  },
  packages: (category?: string) =>
    api.get<ListingPackageCatalog>("/public/listing-packages", {
      params: category === undefined ? {} : { category },
    }),
  getListingPackages: (category?: string) =>
    api.get<ListingPackageCatalog>("/public/listing-packages", {
      params: category === undefined ? {} : { category },
    }),
  create: async (input: CreateListingInput): Promise<AdminListingDetail> => {
    const response = await api.post<{ listing: AdminListingDetail }>(
      "/listings",
      input,
    );

    return response.listing;
  },
  createListing: async (
    input: CreateListingInput,
  ): Promise<AdminListingDetail> => {
    const response = await api.post<{ listing: AdminListingDetail }>(
      "/listings",
      input,
    );

    return response.listing;
  },
  update: async (
    listingId: number,
    input: UpdateListingInput,
  ): Promise<AdminListingDetail> => {
    const response = await api.patch<{ listing: AdminListingDetail }>(
      `/listings/${listingId}`,
      input,
    );

    return response.listing;
  },
  updateListing: async (
    listingId: number,
    input: UpdateListingInput,
  ): Promise<AdminListingDetail> => {
    const response = await api.patch<{ listing: AdminListingDetail }>(
      `/listings/${listingId}`,
      input,
    );

    return response.listing;
  },
  purchase: (
    listingId: number,
    packageId: number,
    idempotencyKey: string,
    type: ListingOrderType = "new",
  ) =>
    api.post<ListingOrderResult>(
      `/listings/${listingId}/orders`,
      { packageId, type },
      { idempotencyKey },
    ),
  createListingOrder: (
    listingId: number,
    input: CreateListingOrderInput,
    idempotencyKey: string,
  ) =>
    api.post<ListingOrderResult>(
      `/listings/${listingId}/orders`,
      input,
      { idempotencyKey },
    ),
  verifyVnpayReturn: (query: Record<string, string>) =>
    api.get<ListingPaymentResult>("/public/payments/vnpay/return", {
      params: query,
      skipAuth: true,
      skipRefresh: true,
    }),
  submit: async (listingId: number): Promise<AdminListingDetail> => {
    const response = await api.post<{ listing: AdminListingDetail }>(
      `/listings/${listingId}/submit`,
    );

    return response.listing;
  },
  submitListing: async (listingId: number): Promise<AdminListingDetail> => {
    const response = await api.post<{ listing: AdminListingDetail }>(
      `/listings/${listingId}/submit`,
    );

    return response.listing;
  },
  favorite: (listingId: number) =>
    api.post<null>(`/listings/${listingId}/favorite`),
  unfavorite: (listingId: number) =>
    api.delete<null>(`/listings/${listingId}/favorite`),
  setVisibility: (listingId: number, hidden: boolean) =>
    api.patch<{ listing: MyListing }>(`/listings/${listingId}/visibility`, {
      hidden,
    }),
  remove: (listingId: number) => api.delete<null>(`/listings/${listingId}`),
  deleteListing: (listingId: number) =>
    api.delete<null>(`/listings/${listingId}`),
  listAdmin: (query: AdminListingQuery = {}) =>
    api.paginated<MyListing>({
      method: "GET",
      url: "/admin/listings",
      params: query,
    }),
  approve: async (listingId: number): Promise<MyListing> => {
    const response = await api.post<{ listing: MyListing }>(
      `/admin/listings/${listingId}/approve`,
    );

    return response.listing;
  },
  reject: async (listingId: number, reason: string): Promise<MyListing> => {
    const response = await api.post<{ listing: MyListing }>(
      `/admin/listings/${listingId}/reject`,
      { reason },
    );

    return response.listing;
  },
  adminHide: async (listingId: number, reason?: string): Promise<MyListing> => {
    const response = await api.post<{ listing: MyListing }>(
      `/admin/listings/${listingId}/hide`,
      reason === undefined ? {} : { reason },
    );

    return response.listing;
  },
  adminRestore: async (listingId: number): Promise<MyListing> => {
    const response = await api.post<{ listing: MyListing }>(
      `/admin/listings/${listingId}/restore`,
    );

    return response.listing;
  },
  listAdminOrders: (query: AdminListingOrderQuery = {}) =>
    api.paginated<AdminListingOrder>({
      method: "GET",
      url: "/admin/orders",
      params: query,
    }),
  listAdminBoostPrices: async (): Promise<AdminBoostPrice[]> => {
    const response = await api.get<{ prices: AdminBoostPrice[] }>(
      "/admin/listing-boost-prices",
    );

    return response.prices;
  },
  updateAdminBoostPrice: async (
    packageId: number,
    input: UpdateBoostPriceInput,
  ): Promise<AdminBoostPrice> => {
    const response = await api.patch<{ price: AdminBoostPrice }>(
      `/admin/listing-boost-prices/${packageId}`,
      input,
    );

    return response.price;
  },
  listAdminPackages: async (): Promise<AdminListingPackage[]> => {
    const response = await api.get<{ packages: AdminListingPackage[] }>(
      "/admin/listing-packages",
    );

    return response.packages;
  },
  updateAdminPackage: async (
    packageId: number,
    input: UpdateAdminPackageInput,
  ): Promise<AdminListingPackage> => {
    const response = await api.patch<{ package: AdminListingPackage }>(
      `/admin/listing-packages/${packageId}`,
      input,
    );

    return response.package;
  },
});

export type ListingApi = ReturnType<typeof createListingApi>;
