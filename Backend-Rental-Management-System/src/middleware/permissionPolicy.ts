import type { ResourceScope } from '../types/rbac';
import type { EffectivePermission } from '../types/user';

export const matchingPermissionGrants = (
  permissions: EffectivePermission[],
  code: string,
): EffectivePermission[] => permissions.filter((permission) => permission.code === code);

/**
 * Kiểm tra một tập grant đã lọc theo permission code có cho phép user hay không.
 * Hàm thuần, không truy cập DB — đây là lõi của ma trận test.
 */
export const isPermissionGranted = (
  grants: EffectivePermission[],
  userId: number,
  scope?: ResourceScope,
): boolean => {
  if (grants.some((grant) => grant.scopeType === 'platform')) {
    return true;
  }

  if (scope === undefined) {
    return false;
  }

  return grants.some((grant) => {
    if (grant.scopeType === 'self') {
      return (
        scope.ownerUserIds.includes(userId) || scope.subjectUserIds.includes(userId)
      );
    }

    if (grant.scopeType === 'house') {
      return scope.houseId !== null && grant.houseId === scope.houseId;
    }

    return false;
  });
};