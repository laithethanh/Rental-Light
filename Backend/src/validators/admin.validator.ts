import { z } from 'zod';
import { USER_STATUSES } from '../models';

export const adminUserIdParamSchema = z.object({
  userId: z.coerce
    .number()
    .int('Mã người dùng không hợp lệ.')
    .positive('Mã người dùng không hợp lệ.'),
});

export const adminRoleAssignmentParamSchema = z.object({
  userId: z.coerce
    .number()
    .int('Mã người dùng không hợp lệ.')
    .positive('Mã người dùng không hợp lệ.'),
  assignmentId: z.coerce
    .number()
    .int('Mã phân quyền không hợp lệ.')
    .positive('Mã phân quyền không hợp lệ.'),
});

export const listAdminUsersQuerySchema = z.object({
  page: z.coerce.number().int('Trang không hợp lệ.').min(1).default(1),
  limit: z.coerce
    .number()
    .int('Số lượng không hợp lệ.')
    .min(1)
    .max(100)
    .default(20),
  search: z.string().trim().max(100, 'Từ khóa tìm kiếm quá dài.').optional(),
  status: z.enum(USER_STATUSES).optional(),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'locked'], {
    message: 'Trạng thái tài khoản không hợp lệ.',
  }),
});

export const assignRoleSchema = z.object({
  roleId: z.coerce
    .number()
    .int('Vai trò không hợp lệ.')
    .positive('Vai trò không hợp lệ.'),
  houseId: z.coerce
    .number()
    .int('Nhà không hợp lệ.')
    .positive('Nhà không hợp lệ.')
    .nullable()
    .optional(),
  expiresAt: z.coerce.date().nullable().optional(),
});

export type ListAdminUsersQueryInput = z.infer<typeof listAdminUsersQuerySchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
export type AssignRoleInput = z.infer<typeof assignRoleSchema>;