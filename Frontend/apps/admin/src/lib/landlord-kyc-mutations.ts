import { ApiError, getApiErrorMessage } from "@repo/api-client";
import type { AdminLandlordDetail } from "@repo/types";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { adminApi } from "./admin-api";
import { adminKeys } from "./query-keys";

export type LandlordKycStatus = AdminLandlordDetail["profile"]["kycStatus"];
export type LandlordIdentityDetail = AdminLandlordDetail["identity"];

const LANDLORD_APPLICATION_ERROR_MESSAGES: Record<string, string> = {
  IDENTITY_INCOMPLETE:
    "Hồ sơ định danh chưa đầy đủ. Vui lòng bổ sung trước khi duyệt.",
  LANDLORD_KYC_INVALID_STATE:
    "Trạng thái hồ sơ đã thay đổi. Đang tải lại dữ liệu mới nhất.",
  REASON_REQUIRED: "Vui lòng nhập lý do.",
  COMMISSION_OUT_OF_RANGE: "Tỷ lệ hoa hồng phải từ 0 đến 100.",
  USER_NOT_FOUND: "Không tìm thấy người dùng.",
  LANDLORD_APPLICATION_NOT_FOUND: "Không tìm thấy hồ sơ chủ trọ.",
  ROLE_ALREADY_ASSIGNED: "Người dùng đã có vai trò chủ trọ.",
};

export function getLandlordKycErrorCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

export function shouldRefetchLandlordApplicationOnError(
  error: unknown,
): boolean {
  const code = getLandlordKycErrorCode(error);

  if (error instanceof ApiError && error.status === 404) {
    return true;
  }

  return (
    code === "IDENTITY_INCOMPLETE" ||
    code === "LANDLORD_KYC_INVALID_STATE" ||
    code === "USER_NOT_FOUND" ||
    code === "LANDLORD_APPLICATION_NOT_FOUND"
  );
}

export function getLandlordMutationErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 403) {
    return "Bạn không có quyền thực hiện thao tác này.";
  }

  const code = getLandlordKycErrorCode(error);

  if (
    code !== undefined &&
    LANDLORD_APPLICATION_ERROR_MESSAGES[code] !== undefined
  ) {
    return LANDLORD_APPLICATION_ERROR_MESSAGES[code];
  }

  return getApiErrorMessage(
    error,
    "Không thể thực hiện thao tác. Vui lòng thử lại.",
  );
}

export function getMissingIdentityItems(
  identity: Pick<
    LandlordIdentityDetail,
    "idCardNumberMasked" | "idCardNumberLast3" | "media"
  >,
): string[] {
  const missing: string[] = [];

  if (
    identity.idCardNumberMasked === null &&
    identity.idCardNumberLast3 === null
  ) {
    missing.push("Số CCCD");
  }

  if (identity.media.front.mediaId === null) {
    missing.push("Ảnh CCCD mặt trước");
  }

  if (identity.media.back.mediaId === null) {
    missing.push("Ảnh CCCD mặt sau");
  }

  return missing;
}

export function invalidateLandlordApplicationQueries(
  queryClient: QueryClient,
  userId?: number,
): void {
  void queryClient.invalidateQueries({
    queryKey: ["admin", "landlord-applications"],
  });

  if (userId !== undefined) {
    void queryClient.invalidateQueries({
      queryKey: adminKeys.landlordApplication(userId),
    });
  }

  void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
}

function useLandlordMutation<TVariables>(
  mutationFn: (variables: TVariables) => Promise<AdminLandlordDetail>,
  getUserId: (variables: TVariables) => number,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn,
    onSuccess: (data, variables) => {
      const userId = getUserId(variables);
      queryClient.setQueryData(adminKeys.landlordApplication(userId), data);
      invalidateLandlordApplicationQueries(queryClient, userId);
    },
    onError: (error, variables) => {
      if (shouldRefetchLandlordApplicationOnError(error)) {
        invalidateLandlordApplicationQueries(
          queryClient,
          getUserId(variables),
        );
      }
    },
  });
}

export function useApproveLandlordMutation() {
  return useLandlordMutation(
    ({ userId }: { userId: number }) => adminApi.approveLandlord(userId),
    ({ userId }) => userId,
  );
}

export function useRejectLandlordMutation() {
  return useLandlordMutation(
    ({ userId, reason }: { userId: number; reason: string }) =>
      adminApi.rejectLandlord(userId, reason),
    ({ userId }) => userId,
  );
}

export function useSuspendLandlordMutation() {
  return useLandlordMutation(
    ({ userId, reason }: { userId: number; reason: string }) =>
      adminApi.suspendLandlord(userId, reason),
    ({ userId }) => userId,
  );
}

export function useReinstateLandlordMutation() {
  return useLandlordMutation(
    ({ userId }: { userId: number }) => adminApi.reinstateLandlord(userId),
    ({ userId }) => userId,
  );
}

export function useUpdateLandlordCommissionMutation() {
  return useLandlordMutation(
    ({
      userId,
      commissionPercent,
    }: {
      userId: number;
      commissionPercent: string | null;
    }) => adminApi.updateLandlordCommission(userId, commissionPercent),
    ({ userId }) => userId,
  );
}
