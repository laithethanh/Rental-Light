import { describe, expect, it } from 'vitest';
import {
  adminRoleAssignmentParamSchema,
  adminUserIdParamSchema,
  assignRoleSchema,
  listAdminUsersQuerySchema,
  updateUserStatusSchema,
} from '../../validators/admin.validator';

describe('Admin validators', () => {
  it('áp dụng mặc định phân trang', () => {
    expect(listAdminUsersQuerySchema.parse({})).toEqual({ page: 1, limit: 20 });
  });

  it('ép kiểu và trim tham số tìm kiếm', () => {
    expect(
      listAdminUsersQuerySchema.parse({ page: '2', limit: '50', search: '  an  ' }),
    ).toEqual({ page: 2, limit: 50, search: 'an' });
  });

  it('từ chối phân trang ngoài khoảng', () => {
    expect(listAdminUsersQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(listAdminUsersQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(listAdminUsersQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
  });

  it('chỉ chấp nhận trạng thái người dùng hợp lệ', () => {
    expect(listAdminUsersQuerySchema.parse({ status: 'locked' })).toMatchObject({
      status: 'locked',
    });
    expect(listAdminUsersQuerySchema.safeParse({ status: 'banned' }).success).toBe(false);
  });

  it('kiểm tra trạng thái cập nhật', () => {
    expect(updateUserStatusSchema.parse({ status: 'active' })).toEqual({
      status: 'active',
    });
    expect(updateUserStatusSchema.safeParse({ status: 'deleted' }).success).toBe(false);
  });

  it('ép kiểu tham số userId và assignmentId', () => {
    expect(adminUserIdParamSchema.parse({ userId: '7' })).toEqual({ userId: 7 });
    expect(
      adminRoleAssignmentParamSchema.parse({ userId: '7', assignmentId: '9' }),
    ).toEqual({ userId: 7, assignmentId: 9 });
    expect(adminUserIdParamSchema.safeParse({ userId: '-1' }).success).toBe(false);
    expect(adminRoleAssignmentParamSchema.safeParse({ userId: '7', assignmentId: '0' }).success).toBe(
      false,
    );
  });

  it('ép kiểu yêu cầu gán vai trò', () => {
    expect(assignRoleSchema.parse({ roleId: '3' })).toEqual({ roleId: 3 });
    expect(assignRoleSchema.parse({ roleId: '3', houseId: null })).toEqual({
      roleId: 3,
      houseId: null,
    });
    expect(
      assignRoleSchema.parse({
        roleId: '3',
        houseId: '4',
        expiresAt: '2026-12-31',
      }),
    ).toEqual({
      roleId: 3,
      houseId: 4,
      expiresAt: new Date('2026-12-31'),
    });
  });

  it('từ chối roleId/houseId không hợp lệ', () => {
    expect(assignRoleSchema.safeParse({ roleId: '0' }).success).toBe(false);
    expect(assignRoleSchema.safeParse({ roleId: 'abc' }).success).toBe(false);
    expect(assignRoleSchema.safeParse({ roleId: '3', houseId: '0' }).success).toBe(false);
    expect(
      assignRoleSchema.safeParse({ roleId: '3', expiresAt: 'not-a-date' }).success,
    ).toBe(false);
  });
});
