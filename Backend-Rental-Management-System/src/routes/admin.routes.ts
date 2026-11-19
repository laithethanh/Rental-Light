import { Router } from 'express';
import {
  assignRoleToUser,
  getUserDetail,
  listRoles,
  listUsers,
  revokeRoleFromUser,
  updateUserStatus,
} from '../controllers/admin.controller';
import { PERMISSION_CODES } from '../constants/rbac';
import { authenticate } from '../middleware/auth.middleware';
import {
  adminReadRateLimiter,
  adminWriteRateLimiter,
} from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';
import {
  adminRoleAssignmentParamSchema,
  adminUserIdParamSchema,
  assignRoleSchema,
  listAdminUsersQuerySchema,
  updateUserStatusSchema,
} from '../validators/admin.validator';

const router = Router();

router.get(
  '/admin/users',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.ACCOUNTS_VIEW),
  validateQuery(listAdminUsersQuerySchema),
  listUsers,
);
router.get(
  '/admin/users/:userId',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.ACCOUNTS_VIEW),
  validateParams(adminUserIdParamSchema),
  getUserDetail,
);
router.patch(
  '/admin/users/:userId/status',
  authenticate,
  adminWriteRateLimiter,
  requirePermission(PERMISSION_CODES.ACCOUNTS_MANAGE_OTHERS),
  validateParams(adminUserIdParamSchema),
  validateBody(updateUserStatusSchema),
  updateUserStatus,
);
router.get(
  '/admin/roles',
  authenticate,
  adminReadRateLimiter,
  requirePermission(PERMISSION_CODES.ROLE_VIEW),
  listRoles,
);
router.post(
  '/admin/users/:userId/roles',
  authenticate,
  adminWriteRateLimiter,
  requirePermission(PERMISSION_CODES.ROLE_ASSIGN),
  validateParams(adminUserIdParamSchema),
  validateBody(assignRoleSchema),
  assignRoleToUser,
);
router.delete(
  '/admin/users/:userId/roles/:assignmentId',
  authenticate,
  adminWriteRateLimiter,
  requirePermission(PERMISSION_CODES.ROLE_ASSIGN),
  validateParams(adminRoleAssignmentParamSchema),
  revokeRoleFromUser,
);

export default router;