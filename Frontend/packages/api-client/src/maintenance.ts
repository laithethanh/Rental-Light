import type {
  MaintenancePriority,
  MaintenanceRequest,
  MaintenanceRequestDetail,
  MaintenanceStatus,
  PaginatedItems,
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

export const createMaintenanceApi = (api: ApiClient) => ({
  listMine: (query: ListMaintenanceQuery = {}) =>
    api.paginated<MaintenanceRequest>({
      method: "GET",
      url: "/me/maintenance-requests",
      params: query,
    }),
  get: (requestId: number) =>
    api.get<MaintenanceRequestDetail>(`/maintenance-requests/${requestId}`),
  create: (input: CreateMaintenanceInput) =>
    api.post<MaintenanceRequestDetail>("/maintenance-requests", input),
  cancel: (requestId: number) =>
    api.post<MaintenanceRequest>(`/maintenance-requests/${requestId}/cancel`),
  addComment: (requestId: number, message: string) =>
    api.post<{ id: number; message: string }>(
      `/maintenance-requests/${requestId}/comments`,
      { message },
    ),
  addImages: (requestId: number, imageMediaIds: number[]) =>
    api.post<unknown>(`/maintenance-requests/${requestId}/images`, {
      imageMediaIds,
    }),
});

export type MaintenanceApi = ReturnType<typeof createMaintenanceApi>;
