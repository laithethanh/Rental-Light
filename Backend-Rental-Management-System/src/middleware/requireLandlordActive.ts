import type { Request, RequestHandler } from 'express';
import { assertLandlordApproved } from '../services/landlordAccess.service';
import type { ResourceScope } from '../types/rbac';
import { appError } from '../utils/AppError';

/**
 * Enforces the KYC gate for house-scoped writes using the *owner's* profile.
 * House staff act on behalf of the owner, so the owner must be approved; a
 * suspended or unapproved landlord freezes every write on their inventory.
 * Platform administrators are exempt (they operate through admin routes).
 */
export const requireLandlordActive = (
  resolveScope: (req: Request) => Promise<ResourceScope>,
): RequestHandler => {
  return async (req, _res, next) => {
    try {
      if (req.auth === undefined) {
        throw appError('UNAUTHENTICATED');
      }

      const isPlatformAdmin = req.rbac?.permissions.some(
        (permission) => permission.scopeType === 'platform',
      ) ?? false;

      if (isPlatformAdmin) {
        next();
        return;
      }

      const scope = await resolveScope(req);
      const ownerId = scope.ownerUserIds[0];

      if (ownerId === undefined) {
        throw appError('FORBIDDEN');
      }

      await assertLandlordApproved(ownerId);
      next();
    } catch (error) {
      next(error);
    }
  };
};
