import { Router, type Request } from 'express';
import { PERMISSION_CODES } from '../constants/rbac';
import {
  createBankAccount,
  deactivateBankAccount,
  listBankAccounts,
  requestBankAccountChangeOtp,
  setDefaultBankAccount,
  updateBankAccount,
} from '../controllers/bankAccount.controller';
import { getIdentity, updateIdentity } from '../controllers/identity.controller';
import {
  getLandlordProfile,
  submitApplication,
  updateLandlordProfile,
} from '../controllers/landlord.controller';
import { authenticate } from '../middleware/auth.middleware';
import { accountChangeRateLimiter } from '../middleware/rateLimit.middleware';
import { requirePermission } from '../middleware/requirePermission';
import { validateBody, validateParams } from '../middleware/validate.middleware';
import type { ResourceScope } from '../types/rbac';
import {
  bankAccountIdParamSchema,
  bankAccountReauthSchema,
  createBankAccountSchema,
  updateBankAccountSchema,
} from '../validators/bankAccount.validator';
import { upsertIdentitySchema } from '../validators/identity.validator';
import {
  submitLandlordApplicationSchema,
  updateLandlordProfileSchema,
} from '../validators/landlord.validator';

const router = Router();

const selfScope = async (req: Request): Promise<ResourceScope> => {
  const userId = req.auth?.userId ?? 0;
  return { houseId: null, ownerUserIds: [userId], subjectUserIds: [userId] };
};

const requireView = requirePermission(PERMISSION_CODES.ACCOUNTS_VIEW, {
  resolveScope: selfScope,
});
const requireUpdate = requirePermission(PERMISSION_CODES.ACCOUNTS_UPDATE, {
  resolveScope: selfScope,
});

router.get('/me/identity', authenticate, requireView, getIdentity);
router.put(
  '/me/identity',
  authenticate,
  accountChangeRateLimiter,
  requireUpdate,
  validateBody(upsertIdentitySchema),
  updateIdentity,
);

router.get('/landlord/profile', authenticate, requireView, getLandlordProfile);
router.post(
  '/landlord/applications',
  authenticate,
  accountChangeRateLimiter,
  requireUpdate,
  validateBody(submitLandlordApplicationSchema),
  submitApplication,
);
router.patch(
  '/landlord/profile',
  authenticate,
  accountChangeRateLimiter,
  requireUpdate,
  validateBody(updateLandlordProfileSchema),
  updateLandlordProfile,
);

router.post(
  '/me/bank-accounts/change-otp',
  authenticate,
  accountChangeRateLimiter,
  requireUpdate,
  requestBankAccountChangeOtp,
);
router.get('/me/bank-accounts', authenticate, requireView, listBankAccounts);
router.post(
  '/me/bank-accounts',
  authenticate,
  accountChangeRateLimiter,
  requireUpdate,
  validateBody(createBankAccountSchema),
  createBankAccount,
);
router.patch(
  '/me/bank-accounts/:accountId',
  authenticate,
  accountChangeRateLimiter,
  requireUpdate,
  validateParams(bankAccountIdParamSchema),
  validateBody(updateBankAccountSchema),
  updateBankAccount,
);
router.put(
  '/me/bank-accounts/:accountId/default',
  authenticate,
  accountChangeRateLimiter,
  requireUpdate,
  validateParams(bankAccountIdParamSchema),
  validateBody(bankAccountReauthSchema),
  setDefaultBankAccount,
);
router.delete(
  '/me/bank-accounts/:accountId',
  authenticate,
  accountChangeRateLimiter,
  requireUpdate,
  validateParams(bankAccountIdParamSchema),
  validateBody(bankAccountReauthSchema),
  deactivateBankAccount,
);

export default router;
