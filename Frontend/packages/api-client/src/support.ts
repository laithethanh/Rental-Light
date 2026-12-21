import type {
  AdminActivityLog,
  AdminReport,
  AdminReview,
  SystemReport,
} from "@repo/types";
import type { ApiClient } from "./client";

export const createSupportApi = (api: ApiClient) => ({
  listReports: (query: {
    page?: number;
    limit?: number;
    status?: string;
    targetType?: string;
    reason?: string;
    search?: string;
  }) =>
    api.paginated<AdminReport>({
      method: "GET",
      url: "/admin/reports",
      params: query,
    }),
  getReport: async (reportId: number): Promise<AdminReport> => {
    const response = await api.get<{ report: AdminReport }>(
      `/admin/reports/${reportId}`,
    );

    return response.report;
  },
  updateReportStatus: async (
    reportId: number,
    status: "reviewing" | "resolved" | "dismissed",
    note?: string,
  ): Promise<AdminReport> => {
    const response = await api.patch<{ report: AdminReport }>(
      `/admin/reports/${reportId}/status`,
      note === undefined ? { status } : { status, note },
    );

    return response.report;
  },
  listReviews: (query: {
    page?: number;
    limit?: number;
    status?: string;
    houseId?: number;
    rating?: number;
    search?: string;
  }) =>
    api.paginated<AdminReview>({
      method: "GET",
      url: "/admin/reviews",
      params: query,
    }),
  moderateReview: async (
    reviewId: number,
    status: "visible" | "hidden",
  ): Promise<AdminReview> => {
    const response = await api.patch<{ review: AdminReview }>(
      `/admin/reviews/${reviewId}/status`,
      { status },
    );

    return response.review;
  },
  listActivityLogs: (query: {
    page?: number;
    limit?: number;
    userId?: number;
    actionType?: string;
    entityType?: string;
    entityId?: number;
    search?: string;
    from?: string;
    to?: string;
  }) =>
    api.paginated<AdminActivityLog>({
      method: "GET",
      url: "/admin/activity-logs",
      params: query,
    }),
  getSystemReport: async (
    query: { from?: string; to?: string } = {},
  ): Promise<SystemReport> => {
    const response = await api.get<{ report: SystemReport }>(
      "/admin/system-report",
      { params: query },
    );

    return response.report;
  },
});

export type SupportApi = ReturnType<typeof createSupportApi>;
