import type {
  AssignMaintenanceRequestInput,
  BillDetailResponse,
  ChargeMaintenanceToTenantInput,
  HouseMaintenanceRequest,
  MaintenanceComment,
  MaintenancePriority,
  MaintenanceRequest,
  MaintenanceRequestDetail,
  MaintenanceStatus,
  UpdateMaintenanceStatusInput,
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

export type ChargeMaintenanceResult = BillDetailResponse & { created: boolean };

export const createMaintenanceApi = (api: ApiClient) => ({
  listHouse: (houseId: number, query: ListMaintenanceQuery = {}) =>
    api.paginated<HouseMaintenanceRequest>({
      method: "GET",
      url: `/houses/${houseId}/maintenance-requests`,
      params: query,
    }),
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
  assign: (requestId: number, input: AssignMaintenanceRequestInput) =>
    unwrapRequest(
      api.post<MaintenanceEnvelope<MaintenanceRequestDetail>>(
        `/maintenance-requests/${requestId}/assign`,
        input,
      ),
    ),
  updateStatus: (requestId: number, input: UpdateMaintenanceStatusInput) =>
    unwrapRequest(
      api.post<MaintenanceEnvelope<MaintenanceRequestDetail>>(
        `/maintenance-requests/${requestId}/status`,
        input,
      ),
    ),
  chargeToTenant: (
    requestId: number,
    input: ChargeMaintenanceToTenantInput,
  ) =>
    api.post<ChargeMaintenanceResult>(
      `/maintenance-requests/${requestId}/charge-tenant`,
      input,
    ),
});

export type MaintenanceApi = ReturnType<typeof createMaintenanceApi>;
