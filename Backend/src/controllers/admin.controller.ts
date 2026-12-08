import type { Request, Response } from 'express';
import {
  getAdminUserDetail,
  listAdminUsers,
  updateUserStatus as updateUserStatusService,
} from '../services/adminUser.service';
import {
  assignRole,
  listRolesWithPermissions,
  revokeRoleAssignment,
} from '../services/role.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import { getRequestContext } from '../utils/requestContext';
import type {
  AssignRoleInput,
  ListAdminUsersQueryInput,
  UpdateUserStatusInput,
} from '../validators/admin.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

const requireAccess = (req: Request) => {
  if (req.rbac === undefined) {
    throw appError('FORBIDDEN');
  }

  return req.rbac;
};

export const listUsers = async (req: Request, res: Response): Promise<void> => {
  const query = req.validatedQuery as ListAdminUsersQueryInput;
  const result = await listAdminUsers(query);

  ApiResponse.paginated(
    res,
    result.users,
    query.page,
    query.limit,
    result.total,
    'Lấy danh sách người dùng thành công.',
  );
};

export const getUserDetail = async (req: Request, res: Response): Promise<void> => {
  const { userId } = req.params as unknown as { userId: number };
  const result = await getAdminUserDetail(userId);

  ApiResponse.success(res, result, 'Lấy thông tin người dùng thành công.', 200);
};

export const updateUserStatus = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { userId } = req.params as unknown as { userId: number };
  const payload = req.body as UpdateUserStatusInput;
  const result = await updateUserStatusService(
    auth.userId,
    userId,
    payload,
    getRequestContext(req),
  );

  ApiResponse.success(res, result, 'Cập nhật trạng thái tài khoản thành công.', 200);
};

export const listRoles = async (_req: Request, res: Response): Promise<void> => {
  const roles = await listRolesWithPermissions();

  ApiResponse.success(res, { roles }, 'Lấy danh sách vai trò thành công.', 200);
};

export const assignRoleToUser = async (req: Request, res: Response): Promise<void> => {
  const access = requireAccess(req);
  const { userId } = req.params as unknown as { userId: number };
  const payload = req.body as AssignRoleInput;
  const assignment = await assignRole(
    access,
    {
      userId,
      roleId: payload.roleId,
      houseId: payload.houseId ?? null,
      expiresAt: payload.expiresAt ?? null,
    },
    getRequestContext(req),
  );

  ApiResponse.success(res, { assignment }, 'Gán vai trò thành công.', 201);
};

export const revokeRoleFromUser = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { userId, assignmentId } = req.params as unknown as {
    userId: number;
    assignmentId: number;
  };
  const assignment = await revokeRoleAssignment(
    auth.userId,
    userId,
    assignmentId,
    getRequestContext(req),
  );

  ApiResponse.success(res, { assignment }, 'Gỡ vai trò thành công.', 200);
};