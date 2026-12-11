import type {
  MaintenanceComment,
  MaintenancePriority,
  MaintenanceRequest,
  MaintenanceRequestDetail,
  MaintenanceStatus,
} from "@repo/types";
import type { ApiClient } from "./client";

export interface CreateMaintenanceInput {
  contractId: number;
  title: string;
  description?: string;
  priority: MaintenancePriority;
  imageMediaIds?: number[];
}

export interface ListMaintenanceQuery {
  page?: number;
  limit?: number;
  status?: MaintenanceStatus;
  priority?: MaintenancePriority;
}

interface MaintenanceEnvelope<T> {
  maintenanceRequest: T;
}

interface CommentEnvelope {
  comment: MaintenanceComment;
}

const unwrapRequest = async <T>(
  promise: Promise<MaintenanceEnvelope<T>>,
): Promise<T> => {
  const response = await promise;

  return response.maintenanceRequest;
};

export const createMaintenanceApi = (api: ApiClient) => ({
  listMine: (query: ListMaintenanceQuery = {}) =>
    api.paginated<MaintenanceRequest>({
      method: "GET",
      url: "/me/maintenance-requests",
      params: query,
    }),
  get: (requestId: number) =>
    unwrapRequest(
      api.get<MaintenanceEnvelope<MaintenanceRequestDetail>>(
        `/maintenance-requests/${requestId}`,
      ),
    ),
  create: (input: CreateMaintenanceInput) =>
    unwrapRequest(
      api.post<MaintenanceEnvelope<MaintenanceRequestDetail>>(
        "/maintenance-requests",
        input,
      ),
    ),
  cancel: (requestId: number) =>
    unwrapRequest(
      api.post<MaintenanceEnvelope<MaintenanceRequest>>(
        `/maintenance-requests/${requestId}/cancel`,
      ),
    ),
  addComment: async (requestId: number, message: string): Promise<MaintenanceComment> => {
    const response = await api.post<CommentEnvelope>(
      `/maintenance-requests/${requestId}/comments`,
      { message },
    );

    return response.comment;
  },
  addImages: (requestId: number, imageMediaIds: number[]) =>
    unwrapRequest(
      api.post<MaintenanceEnvelope<MaintenanceRequestDetail>>(
        `/maintenance-requests/${requestId}/images`,
        { imageMediaIds },
      ),
    ),
});

export type MaintenanceApi = ReturnType<typeof createMaintenanceApi>;
