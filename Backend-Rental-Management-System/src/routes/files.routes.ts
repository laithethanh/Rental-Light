import { Router } from 'express';
import { getSignedFileUrl } from '../controllers/files.controller';
import { loadAccessSnapshot } from '../middleware/access.middleware';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import { fileSignedUrlRateLimiter } from '../middleware/rateLimit.middleware';
import { validateQuery } from '../middleware/validate.middleware';
import { signedFileQuerySchema } from '../validators/uploads.validator';

const router = Router();

router.get(
  '/files/signed-url',
  authenticate,
  fileSignedUrlRateLimiter,
  requireActiveUser,
  loadAccessSnapshot,
  validateQuery(signedFileQuerySchema),
  getSignedFileUrl,
);

export default router;
