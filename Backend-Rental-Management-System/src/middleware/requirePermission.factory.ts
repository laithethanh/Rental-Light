import type { Request, RequestHandler } from 'express';
import type { PermissionCode } from '../constants/rbac';
import type { ResourceScope, UserAccessSnapshot } from '../types/rbac';
import { appError } from '../utils/AppError';
import { isPermissionGranted, matchingPermissionGrants } from './permissionPolicy';

export interface PermissionMiddlewareDeps {
  loadAccess: (userId: number) => Promise<UserAccessSnapshot>;
}

export interface RequirePermissionOptions {
  /**
   * Suy ra phạm vi tài nguyên từ request (luôn từ DB, không tin houseId client gửi).
   * Bắt buộc khi route có thể được cấp quyền bởi scope `self` hoặc `house`.
   */
  resolveScope?: (req: Request) => Promise<ResourceScope>;
  /**
   * Chỉ kiểm tra sự tồn tại của quyền, bỏ qua kiểm tra phạm vi. Chỉ dùng cho các
   * endpoint danh sách mà kết quả sẽ được lọc theo phạm vi ở tầng truy vấn.
   */
  allowAnyScope?: boolean;
}

export type RequirePermission = (
  code: PermissionCode | string,
  options?: RequirePermissionOptions,
) => RequestHandler;

export const createRequirePermission = (
  deps: PermissionMiddlewareDeps,
): RequirePermission => {
  return (code, options = {}) => {
    return async (req, _res, next) => {
      try {
        if (req.auth === undefined) {
          throw appError('UNAUTHENTICATED');
        }

        const access = await deps.loadAccess(req.auth.userId);

        if (access.status === 'locked') {
          throw appError('ACCOUNT_NOT_ACTIVE');
        }

        const grants = matchingPermissionGrants(access.permissions, code);

        if (grants.length === 0) {
          throw appError('FORBIDDEN', { details: { permission: code } });
        }

        const hasPlatformGrant = grants.some((grant) => grant.scopeType === 'platform');
        let scope: ResourceScope | undefined;

        if (options.allowAnyScope !== true && !hasPlatformGrant) {
          if (options.resolveScope === undefined) {
            throw appError('FORBIDDEN', {
              details: { permission: code, reason: 'missing_scope_resolver' },
            });
          }

          scope = await options.resolveScope(req);
        }

        if (options.allowAnyScope !== true && !isPermissionGranted(grants, access.userId, scope)) {
          throw appError('FORBIDDEN', { details: { permission: code } });
        }

        req.rbac = access;
        next();
      } catch (error) {
        next(error);
      }
    };
  };
};