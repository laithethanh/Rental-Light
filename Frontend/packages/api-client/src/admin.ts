import type {
  AdminLandlordDetail,
  AdminLandlordListItem,
  AdminUserDetail,
  AdminUserListItem,
  RoleAssignmentSummary,
  RoleWithPermissions,
} from "@repo/types";
import type { ApiClient } from "./client";

export const createAdminApi = (api: ApiClient) => ({
  listUsers: (query: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
  }) =>
    api.paginated<AdminUserListItem>({
      method: "GET",
      url: "/admin/users",
      params: query,
    }),
  getUser: (userId: number) =>
    api.get<AdminUserDetail>(`/admin/users/${userId}`),
  updateUserStatus: (userId: number, status: "active" | "locked") =>
    api.patch<AdminUserDetail>(`/admin/users/${userId}/status`, { status }),
  listRoles: async (): Promise<RoleWithPermissions[]> => {
    const response = await api.get<{ roles: RoleWithPermissions[] }>(
      "/admin/roles",
    );

    return response.roles;
  },
  assignRole: (
    userId: number,
    input: { roleId: number; expiresAt?: string | null },
  ) =>
    api.post<{ assignment: RoleAssignmentSummary }>(
      `/admin/users/${userId}/roles`,
      input,
    ),
  revokeRole: (userId: number, assignmentId: number) =>
    api.delete<{ assignment: RoleAssignmentSummary }>(
      `/admin/users/${userId}/roles/${assignmentId}`,
    ),
  listLandlordApplications: (query: {
    page?: number;
    limit?: number;
    kycStatus?: string;
    search?: string;
  }) =>
    api.paginated<AdminLandlordListItem>({
      method: "GET",
      url: "/admin/landlord-applications",
      params: query,
    }),
  getLandlordApplication: (userId: number) =>
    api.get<AdminLandlordDetail>(`/admin/landlord-applications/${userId}`),
  approveLandlord: (userId: number) =>
    api.post<AdminLandlordDetail>(
      `/admin/landlord-applications/${userId}/approve`,
    ),
  rejectLandlord: (userId: number, reason: string) =>
    api.post<AdminLandlordDetail>(
      `/admin/landlord-applications/${userId}/reject`,
      { reason },
    ),
  suspendLandlord: (userId: number, reason: string) =>
    api.post<AdminLandlordDetail>(`/admin/landlords/${userId}/suspend`, {
      reason,
    }),
  reinstateLandlord: (userId: number) =>
    api.post<AdminLandlordDetail>(`/admin/landlords/${userId}/reinstate`),
  updateLandlordCommission: (
    userId: number,
    commissionPercent: string | null,
  ) =>
    api.patch<AdminLandlordDetail>(`/admin/landlords/${userId}/commission`, {
      commissionPercent,
    }),
});

export type AdminApi = ReturnType<typeof createAdminApi>;
