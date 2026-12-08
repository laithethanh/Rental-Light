import type { Request, RequestHandler } from 'express';
import { getAccessSnapshot } from '../services/rbac.service';
import type { ResourceScope } from '../types/rbac';
import { appError } from '../utils/AppError';
import { isPermissionGranted, matchingPermissionGrants } from './permissionPolicy';

/**
 * Cho phép khi người dùng có ÍT NHẤT MỘT trong các quyền được liệt kê, đúng
 * phạm vi tài nguyên. Dùng cho các endpoint mà nhiều vai trò khác nhau (ví dụ
 * người thuê hoặc chủ trọ) cùng được thao tác trên một tài nguyên.
 */
export const requireAnyPermission = (
  codes: string[],
  resolveScope: (req: Request) => Promise<ResourceScope>,
): RequestHandler => {
  return async (req, _res, next) => {
    try {
      if (req.auth === undefined) {
        throw appError('UNAUTHENTICATED');
      }

      const access = await getAccessSnapshot(req.auth.userId);

      if (access.status === 'locked') {
        throw appError('ACCOUNT_NOT_ACTIVE');
      }

      const grantsByCode = codes.map((code) =>
        matchingPermissionGrants(access.permissions, code),
      );
      const hasPlatformGrant = grantsByCode.some((grants) =>
        grants.some((grant) => grant.scopeType === 'platform'),
      );

      if (!hasPlatformGrant) {
        const scope = await resolveScope(req);
        const granted = grantsByCode.some((grants) =>
          isPermissionGranted(grants, access.userId, scope),
        );

        if (!granted) {
          throw appError('FORBIDDEN', {
            details: { permissions: codes },
          });
        }
      }

      req.rbac = access;
      next();
    } catch (error) {
      next(error);
    }
  };
};
