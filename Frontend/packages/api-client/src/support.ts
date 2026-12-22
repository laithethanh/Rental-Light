import type {
  AdminActivityLog,
  AdminReport,
  AdminReview,
  CreatedReport,
  CreateReportInput,
  CreateReviewInput,
  HouseReview,
  HouseReviewPage,
  OwnReview,
  ReviewPage,
  SystemReport,
  UpdateReviewInput,
} from "@repo/types";
import type { ApiClient } from "./client";
import type { PaginatedResult } from "./types";

export const createSupportApi = (api: ApiClient) => ({
  createReview: async (input: CreateReviewInput): Promise<OwnReview> => {
    const response = await api.post<{ review: OwnReview }>("/reviews", input);

    return response.review;
  },
  updateReview: async (
    reviewId: number,
    input: UpdateReviewInput,
  ): Promise<OwnReview> => {
    const response = await api.patch<{ review: OwnReview }>(
      `/reviews/${reviewId}`,
      input,
    );

    return response.review;
  },
  replyReview: async (reviewId: number, message: string): Promise<HouseReview> => {
    const response = await api.post<{ review: HouseReview }>(
      `/reviews/${reviewId}/reply`,
      { message },
    );

    return response.review;
  },
  listMyReviews: (query: { page?: number; limit?: number } = {}) =>
    api.paginated<OwnReview>({
      method: "GET",
      url: "/me/reviews",
      params: query,
    }),
  listHouseReviews: async (
    houseId: number,
    query: { page?: number; limit?: number; status?: "visible" | "hidden" } = {},
  ): Promise<{
    data: HouseReview[];
    pagination: PaginatedResult<HouseReview>["pagination"];
    summary: HouseReviewPage["summary"];
  }> => {
    const raw = await api.instance.get(`/houses/${houseId}/reviews`, {
      params: query,
    });
    const envelope = raw.data as {
      data?: HouseReview[];
      pagination?: PaginatedResult<HouseReview>["pagination"];
      summary?: HouseReviewPage["summary"];
    };

    return {
      data: envelope.data ?? [],
      pagination: envelope.pagination ?? null,
      summary: envelope.summary ?? { averageRating: 0, reviewCount: 0 },
    };
  },
  listPublicListingReviews: async (
    slug: string,
    query: { page?: number; limit?: number } = {},
  ): Promise<
    ReviewPage & { pagination: PaginatedResult<unknown>["pagination"] }
  > => {
    const raw = await api.instance.get(
      `/public/listings/${encodeURIComponent(slug)}/reviews`,
      { params: query },
    );
    const envelope = raw.data as {
      data?: ReviewPage["items"];
      pagination?: PaginatedResult<unknown>["pagination"];
      summary?: ReviewPage["summary"];
    };

    return {
      items: envelope.data ?? [],
      pagination: envelope.pagination ?? null,
      summary: envelope.summary ?? { averageRating: 0, reviewCount: 0 },
    };
  },
  createReport: async (input: CreateReportInput): Promise<CreatedReport> => {
    const response = await api.post<{ report: CreatedReport }>("/reports", input);

    return response.report;
  },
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
