import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import * as controller from '../controllers/property.controller';
import { authenticate } from '../middleware/auth.middleware';
import { adminWriteRateLimiter } from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { requireLandlordActive } from '../middleware/requireLandlordActive';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';
import { getResourceScope } from '../services/resourceScope.service';
import type { ResourceScope } from '../types/rbac';
import {
  assignStaffSchema,
  houseIdParamSchema,
  listStaffQuerySchema,
  staffAssignmentByIdParamSchema,
  staffAssignmentParamSchema,
  updateStaffAssignmentSchema,
} from '../validators/property.validator';
import { appError } from '../utils/AppError';

const router = Router();

const selfScope = async (req: Request): Promise<ResourceScope> => {
  const userId = req.auth?.userId ?? 0;
  return { houseId: null, ownerUserIds: [userId], subjectUserIds: [userId] };
};

// Staff management is owner-only: a house-scoped grant (house_manager) must not
// be able to add/remove staff, so resolve with houseId = null.
const houseStrictOwnerScope = async (req: Request): Promise<ResourceScope> => {
  const houseId = Number(req.params.houseId);
  const scope = await getResourceScope(req, 'house', houseId);
  if (scope === null) throw appError('HOUSE_NOT_FOUND');
  return { houseId: null, ownerUserIds: scope.ownerUserIds, subjectUserIds: [] };
};

const requireStaffManage = requirePermission(PERMISSION_CODES.STAFF_MANAGE, { resolveScope: houseStrictOwnerScope });
const requireStaffManageSelf = requirePermission(PERMISSION_CODES.STAFF_MANAGE, { resolveScope: selfScope });
const requireStaffHouseLandlordActive = requireLandlordActive(houseStrictOwnerScope);

router.get('/landlord/staff/roles', authenticate, requireStaffManageSelf, controller.listAssignableStaffRoles);
router.get(
  '/landlord/houses/:houseId/staff',
  authenticate,
  validateParams(houseIdParamSchema),
  requireStaffManage,
  validateQuery(listStaffQuerySchema),
  controller.listHouseStaff,
);
router.post(
  '/landlord/houses/:houseId/staff',
  authenticate,
  adminWriteRateLimiter,
  validateParams(houseIdParamSchema),
  requireStaffManage,
  requireStaffHouseLandlordActive,
  validateBody(assignStaffSchema),
  controller.assignHouseStaff,
);
router.patch(
  '/landlord/houses/:houseId/staff/:userId/assignments/:assignmentId',
  authenticate,
  adminWriteRateLimiter,
  validateParams(staffAssignmentParamSchema),
  requireStaffManage,
  requireStaffHouseLandlordActive,
  validateBody(updateStaffAssignmentSchema),
  controller.updateHouseStaffAssignment,
);
router.delete(
  '/landlord/houses/:houseId/staff/assignments/:userRoleId',
  authenticate,
  adminWriteRateLimiter,
  validateParams(staffAssignmentByIdParamSchema),
  requireStaffManage,
  requireStaffHouseLandlordActive,
  controller.revokeHouseStaffAssignmentById,
);
router.delete(
  '/landlord/houses/:houseId/staff/:userId/assignments/:assignmentId',
  authenticate,
  adminWriteRateLimiter,
  validateParams(staffAssignmentParamSchema),
  requireStaffManage,
  requireStaffHouseLandlordActive,
  controller.revokeHouseStaffAssignment,
);

export default router;
