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

const LISTING_PACKAGE_NOT_FOUND_MESSAGE =
  "Không tìm thấy gói đăng tin. Danh sách có thể đã thay đổi.";
const CONFLICT_MESSAGE = "Dữ liệu đã thay đổi, tải lại.";

export function getListingCatalogErrorCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

export function getListingCatalogErrorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 409) return CONFLICT_MESSAGE;
    if (error.status === 403) {
      return "Bạn không có quyền thực hiện thao tác này.";
    }
    if (
      error.status === 404 ||
      error.code === "LISTING_PACKAGE_NOT_FOUND"
    ) {
      return LISTING_PACKAGE_NOT_FOUND_MESSAGE;
    }
  }

  return getApiErrorMessage(
    error,
    "Không thể cập nhật cấu hình. Vui lòng thử lại.",
  );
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
