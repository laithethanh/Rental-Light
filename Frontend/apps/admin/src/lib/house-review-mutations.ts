import {
  ApiError,
  getApiErrorMessage,
  isGenericStateConflictMessage,
} from "@repo/api-client";
import type { House, HouseDetail } from "@repo/types";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { adminPropertyApi } from "./admin-property-api";
import { adminKeys } from "./query-keys";

const MISSING_HOUSE_FIELD_LABELS: Record<string, string> = {
  description: "mô tả",
  address: "địa chỉ",
  coordinates: "vị trí (vĩ độ/kinh độ)",
  primaryImage: "ảnh chính",
  room: "phòng (cần ít nhất 1 phòng)",
  listedRoom: "phòng đã đăng",
  paymentMode: "hình thức thanh toán",
  defaultBankAccountId: "tài khoản nhận tiền mặc định",
};

const HOUSE_REVIEW_ERROR_MESSAGES: Record<string, string> = {
  LANDLORD_KYC_REQUIRED:
    "Chủ trọ chưa được duyệt KYC. Vui lòng duyệt hồ sơ chủ trọ trước khi thực hiện thao tác này.",
  LISTING_INVALID_STATE:
    "Trạng thái nhà đã thay đổi. Đang tải lại dữ liệu mới nhất.",
  LISTING_NOT_SUBMITTABLE:
    "Nhà chưa đủ điều kiện để duyệt. Vui lòng kiểm tra mô tả, ảnh chính, phòng và tài khoản nhận tiền.",
  HOUSE_NOT_FOUND: "Không tìm thấy nhà.",
  REASON_REQUIRED: "Vui lòng nhập lý do.",
};

export function getHouseReviewErrorCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

function getMissingHouseFieldLabels(error: ApiError): string[] {
  const details = error.details;

  if (typeof details !== "object" || details === null) return [];

  const missing = (details as { missing?: unknown }).missing;

  if (!Array.isArray(missing)) return [];

  return missing
    .filter((item): item is string => typeof item === "string")
    .map((item) => MISSING_HOUSE_FIELD_LABELS[item] ?? item);
}

export function getHouseReviewErrorMessage(error: unknown): string {
  const code = getHouseReviewErrorCode(error);

  if (error instanceof ApiError && code === "LISTING_NOT_SUBMITTABLE") {
    const missingLabels = getMissingHouseFieldLabels(error);

    return missingLabels.length === 0
      ? HOUSE_REVIEW_ERROR_MESSAGES.LISTING_NOT_SUBMITTABLE ?? ""
      : `Nhà chưa đủ điều kiện để duyệt. Còn thiếu: ${missingLabels.join(", ")}.`;
  }

  const mappedMessage =
    code !== undefined ? HOUSE_REVIEW_ERROR_MESSAGES[code] : undefined;

  if (
    mappedMessage !== undefined &&
    !(
      error instanceof ApiError &&
      error.status === 409 &&
      !isGenericStateConflictMessage(error.message)
    )
  ) {
    return mappedMessage;
  }

  if (error instanceof ApiError && error.status === 403) {
    return "Bạn không có quyền thực hiện thao tác này.";
  }

  return getApiErrorMessage(
    error,
    "Không thể cập nhật trạng thái duyệt nhà. Vui lòng thử lại.",
    {
      conflictFallback:
        "Không thể cập nhật trạng thái duyệt nhà vì thông tin nhà vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
    },
  );
}

export function shouldRefetchHouseOnError(error: unknown): boolean {
  const code = getHouseReviewErrorCode(error);

  if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
    return true;
  }

  return code === "LISTING_INVALID_STATE" || code === "HOUSE_NOT_FOUND";
}

export function invalidateHouseQueries(
  queryClient: QueryClient,
  houseId?: number,
): void {
  void queryClient.invalidateQueries({ queryKey: ["admin", "houses"] });

  if (houseId !== undefined) {
    void queryClient.invalidateQueries({ queryKey: adminKeys.house(houseId) });
  }

  void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
}

function useHouseReviewMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<House>,
  getHouseId: (variables: TVariables) => number,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (house, variables) => {
      const houseId = getHouseId(variables);

      queryClient.setQueryData<HouseDetail>(
        adminKeys.house(houseId),
        (current) =>
          current === undefined ? current : { ...current, house },
      );
      invalidateHouseQueries(queryClient, houseId);
    },
    onError: (error, variables) => {
      if (shouldRefetchHouseOnError(error)) {
        invalidateHouseQueries(queryClient, getHouseId(variables));
      }
    },
  });
}

export function useApproveHouseMutation() {
  return useHouseReviewMutation(
    ({ houseId }: { houseId: number }) =>
      adminPropertyApi.approveHouse(houseId),
    ({ houseId }) => houseId,
  );
}

export function useRejectHouseMutation() {
  return useHouseReviewMutation(
    ({ houseId, rejectReason }: { houseId: number; rejectReason: string }) =>
      adminPropertyApi.rejectHouse(houseId, rejectReason),
    ({ houseId }) => houseId,
  );
}

export function useHideHouseMutation() {
  return useHouseReviewMutation(
    ({ houseId, reason }: { houseId: number; reason?: string | null }) =>
      adminPropertyApi.hideHouse(houseId, reason),
    ({ houseId }) => houseId,
  );
}

export function useRestoreHouseMutation() {
  return useHouseReviewMutation(
    ({ houseId }: { houseId: number }) =>
      adminPropertyApi.restoreHouse(houseId),
    ({ houseId }) => houseId,
  );
}
