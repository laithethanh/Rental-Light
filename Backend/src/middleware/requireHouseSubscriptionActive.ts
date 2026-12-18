import type { Request, RequestHandler } from 'express';
import { assertHouseSubscriptionWritable } from '../services/subscription.service';
import type { ResourceScope } from '../types/rbac';
import { appError } from '../utils/AppError';

/**
 * Blocks house configuration writes while the landlord's management-fee
 * subscription for that house is locked. Reads, existing contract/billing
 * operations, payments and buying listings stay available, and platform
 * administrators are exempt.
 */
export const requireHouseSubscriptionWritable = (
  resolveScope: (req: Request) => Promise<ResourceScope>,
): RequestHandler => {
  return async (req, _res, next) => {
    try {
      if (req.auth === undefined) {
        throw appError('UNAUTHENTICATED');
      }

      const isPlatformAdmin =
        req.rbac?.permissions.some(
          (permission) => permission.scopeType === 'platform',
        ) ?? false;

      if (isPlatformAdmin) {
        next();
        return;
      }

      const scope = await resolveScope(req);

      if (scope.houseId !== null) {
        await assertHouseSubscriptionWritable(scope.houseId);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};
