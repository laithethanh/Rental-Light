import {
  ApiError,
  getApiErrorMessage,
  isGenericStateConflictMessage,
} from "@repo/api-client";
import type { AdminReport } from "@repo/types";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { adminKeys } from "./query-keys";
import { supportApi } from "./support-api";

export type ReportStatusUpdate = "reviewing" | "resolved" | "dismissed";

export interface UpdateReportStatusVariables {
  reportId: number;
  status: ReportStatusUpdate;
  note?: string;
}

const REPORT_MUTATION_ERROR_MESSAGES: Record<string, string> = {
  STATE_CONFLICT:
    "Báo cáo đã được xử lý bởi người khác. Đang tải lại dữ liệu mới nhất.",
  REPORT_NOT_FOUND: "Không tìm thấy báo cáo.",
  FORBIDDEN: "Bạn không có quyền thực hiện thao tác này.",
};

export function getReportErrorCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

export function getReportMutationErrorMessage(error: unknown): string {
  const code = getReportErrorCode(error);
  const mappedMessage =
    code !== undefined ? REPORT_MUTATION_ERROR_MESSAGES[code] : undefined;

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
    "Không thể cập nhật trạng thái báo cáo. Vui lòng thử lại.",
    {
      conflictFallback:
        "Không thể cập nhật trạng thái báo cáo vì báo cáo này vừa được xử lý ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
    },
  );
}

export function shouldRefetchReportOnError(error: unknown): boolean {
  const code = getReportErrorCode(error);

  if (
    error instanceof ApiError &&
    (error.status === 404 || error.status === 409)
  ) {
    return true;
  }

  return code === "STATE_CONFLICT" || code === "REPORT_NOT_FOUND";
}

export function invalidateReportQueries(
  queryClient: QueryClient,
  reportId?: number,
): void {
  void queryClient.invalidateQueries({ queryKey: ["admin", "reports"] });

  if (reportId !== undefined) {
    void queryClient.invalidateQueries({
      queryKey: adminKeys.report(reportId),
    });
  }

  void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
}

export function useUpdateReportStatusMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ reportId, status, note }: UpdateReportStatusVariables) =>
      supportApi.updateReportStatus(reportId, status, note),
    onSuccess: (report, variables) => {
      queryClient.setQueryData<AdminReport>(
        adminKeys.report(variables.reportId),
        report,
      );
      invalidateReportQueries(queryClient, variables.reportId);
    },
    onError: (error, variables) => {
      if (shouldRefetchReportOnError(error)) {
        invalidateReportQueries(queryClient, variables.reportId);
      }
    },
  });
}
