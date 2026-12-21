import { ApiError, getApiErrorMessage } from "@repo/api-client";
import type {
  AdminBoostPrice,
  AdminListingPackage,
  UpdateAdminPackageInput,
  UpdateBoostPriceInput,
} from "@repo/api-client";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { listingApi } from "./listing-api";
import { adminKeys } from "./query-keys";

export type ListingCatalogTarget = "package" | "boostPrice";

const LISTING_CATALOG_COPY: Record<
  ListingCatalogTarget,
  {
    forbidden: string;
    notFound: string;
    fallback: string;
    conflictFallback: string;
  }
> = {
  package: {
    forbidden: "Bạn không có quyền cập nhật gói đăng tin.",
    notFound: "Không tìm thấy gói đăng tin. Danh sách có thể đã thay đổi.",
    fallback: "Không thể cập nhật gói đăng tin. Vui lòng thử lại.",
    conflictFallback:
      "Không thể cập nhật gói đăng tin vì gói này vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
  },
  boostPrice: {
    forbidden: "Bạn không có quyền cập nhật giá đẩy tin.",
    notFound:
      "Không tìm thấy gói đăng tin để cập nhật giá đẩy tin. Danh sách có thể đã thay đổi.",
    fallback: "Không thể cập nhật giá đẩy tin. Vui lòng thử lại.",
    conflictFallback:
      "Không thể cập nhật giá đẩy tin vì gói hoặc bảng giá vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
  },
};

export function getListingCatalogErrorCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

export function getListingCatalogErrorMessage(
  error: unknown,
  target: ListingCatalogTarget,
): string {
  const copy = LISTING_CATALOG_COPY[target];

  if (error instanceof ApiError) {
    if (error.status === 403) {
      return copy.forbidden;
    }
    if (
      error.status === 404 ||
      error.code === "LISTING_PACKAGE_NOT_FOUND"
    ) {
      return copy.notFound;
    }
  }

  return getApiErrorMessage(error, copy.fallback, {
    conflictFallback: copy.conflictFallback,
  });
}

export function isListingCatalogConflictError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return false;

  return (
    error.status === 404 ||
    error.status === 409 ||
    error.code === "LISTING_PACKAGE_NOT_FOUND"
  );
}

export function invalidateListingCatalogQueries(queryClient: QueryClient): void {
  void queryClient.invalidateQueries({ queryKey: adminKeys.packages() });
  void queryClient.invalidateQueries({ queryKey: adminKeys.boostPrices() });
  void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
}

export interface UpdateAdminPackageVariables {
  packageId: number;
  input: UpdateAdminPackageInput;
}

export interface UpdateBoostPriceVariables {
  packageId: number;
  input: UpdateBoostPriceInput;
}

export function useUpdateAdminPackageMutation() {
  const queryClient = useQueryClient();

  return useMutation<AdminListingPackage, Error, UpdateAdminPackageVariables>({
    mutationFn: ({ packageId, input }) =>
      listingApi.updateAdminPackage(packageId, input),
    onSuccess: () => {
      invalidateListingCatalogQueries(queryClient);
    },
    onError: (error) => {
      if (isListingCatalogConflictError(error)) {
        invalidateListingCatalogQueries(queryClient);
      }
    },
  });
}

export function useUpdateBoostPriceMutation() {
  const queryClient = useQueryClient();

  return useMutation<AdminBoostPrice, Error, UpdateBoostPriceVariables>({
    mutationFn: ({ packageId, input }) =>
      listingApi.updateAdminBoostPrice(packageId, input),
    onSuccess: () => {
      invalidateListingCatalogQueries(queryClient);
    },
    onError: (error) => {
      if (isListingCatalogConflictError(error)) {
        invalidateListingCatalogQueries(queryClient);
      }
    },
  });
}
