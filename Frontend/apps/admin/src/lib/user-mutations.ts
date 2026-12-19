import {
  ApiError,
  getApiErrorMessage,
  type PaginatedResult,
} from "@repo/api-client";
import type { AdminUserDetail, AdminUserListItem } from "@repo/types";
import {
  useMutation,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { adminApi } from "./admin-api";
import { adminKeys } from "./query-keys";

export type UserAccountStatus = "active" | "locked";

export interface UpdateUserStatusVariables {
  userId: number;
  status: UserAccountStatus;
}

export interface AssignRoleVariables {
  userId: number;
  roleId: number;
  expiresAt: string | null;
}

export interface RevokeRoleVariables {
  userId: number;
  assignmentId: number;
}

const USER_MUTATION_ERROR_MESSAGES: Record<string, string> = {
  CANNOT_MODIFY_SELF: "Bạn không thể thực hiện thao tác này với chính mình.",
  LAST_ADMIN_PROTECTED: "Không thể thay đổi quản trị viên cuối cùng.",
  ROLE_ALREADY_ASSIGNED: "Người dùng đã có vai trò này.",
  STATE_CONFLICT: "Dữ liệu đã thay đổi. Vui lòng thử lại.",
  ROLE_NOT_ASSIGNABLE: "Bạn không được gán vai trò này.",
  ROLE_SCOPE_MISMATCH: "Phạm vi của vai trò không khớp.",
  ROLE_NOT_FOUND: "Không tìm thấy vai trò.",
  ROLE_ASSIGNMENT_NOT_FOUND: "Phân quyền không còn tồn tại hoặc đã bị thu hồi.",
  USER_NOT_FOUND: "Không tìm thấy người dùng.",
  ACCOUNT_NOT_ACTIVE: "Tài khoản hiện không hoạt động.",
};

export function getApiErrorCode(error: unknown): string | undefined {
  return error instanceof ApiError ? error.code : undefined;
}

export function shouldRefetchUserOnError(error: unknown): boolean {
  const code = getApiErrorCode(error);

  return (
    code === "STATE_CONFLICT" ||
    code === "ROLE_ALREADY_ASSIGNED" ||
    code === "ROLE_ASSIGNMENT_NOT_FOUND"
  );
}

export function getUserMutationErrorMessage(error: unknown): string {
  const code = getApiErrorCode(error);

  if (code !== undefined && USER_MUTATION_ERROR_MESSAGES[code] !== undefined) {
    return USER_MUTATION_ERROR_MESSAGES[code];
  }

  return getApiErrorMessage(
    error,
    "Không thể thực hiện thao tác. Vui lòng thử lại.",
  );
}

export function invalidateUserQueries(
  queryClient: QueryClient,
  userId?: number,
): void {
  void queryClient.invalidateQueries({ queryKey: ["admin", "users"] });

  if (userId !== undefined) {
    void queryClient.invalidateQueries({ queryKey: adminKeys.user(userId) });
  }

  void queryClient.invalidateQueries({ queryKey: ["admin", "dashboard"] });
}

export function useUpdateUserStatusMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: UpdateUserStatusVariables) =>
      adminApi.updateUserStatus(variables.userId, variables.status),
    onSuccess: (data, variables) => {
      queryClient.setQueryData(adminKeys.user(variables.userId), data);
      queryClient.setQueriesData<PaginatedResult<AdminUserListItem>>(
        { queryKey: ["admin", "users"] },
        (previous) =>
          previous === undefined
            ? previous
            : {
                ...previous,
                data: previous.data.map((user) =>
                  user.id === variables.userId
                    ? { ...user, status: data.user.status }
                    : user,
                ),
              },
      );
      invalidateUserQueries(queryClient, variables.userId);
    },
    onError: (error, variables) => {
      if (shouldRefetchUserOnError(error)) {
        invalidateUserQueries(queryClient, variables.userId);
      }
    },
  });
}

export function useAssignRoleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: AssignRoleVariables) =>
      adminApi.assignRole(variables.userId, {
        roleId: variables.roleId,
        expiresAt: variables.expiresAt,
      }),
    onSuccess: (data, variables) => {
      queryClient.setQueryData<AdminUserDetail>(
        adminKeys.user(variables.userId),
        (previous) =>
          previous === undefined
            ? previous
            : {
                user: { ...previous.user, roles: [data.assignment] },
                sessions: [],
              },
      );
      invalidateUserQueries(queryClient, variables.userId);
    },
    onError: (error, variables) => {
      if (shouldRefetchUserOnError(error)) {
        invalidateUserQueries(queryClient, variables.userId);
      }
    },
  });
}

export function useRevokeRoleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: RevokeRoleVariables) =>
      adminApi.revokeRole(variables.userId, variables.assignmentId),
    onSuccess: (_data, variables) => {
      queryClient.setQueryData<AdminUserDetail>(
        adminKeys.user(variables.userId),
        (previous) =>
          previous === undefined
            ? previous
            : {
                user: {
                  ...previous.user,
                  roles: previous.user.roles.filter(
                    (role) => role.id !== variables.assignmentId,
                  ),
                },
                sessions: [],
              },
      );
      invalidateUserQueries(queryClient, variables.userId);
    },
    onError: (error, variables) => {
      if (shouldRefetchUserOnError(error)) {
        invalidateUserQueries(queryClient, variables.userId);
      }
    },
  });
}
