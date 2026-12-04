import { Router } from 'express';
import { env } from '../config/env';
import { complete, presign, proxyUpload } from '../controllers/uploads.controller';
import { loadAccessSnapshot } from '../middleware/access.middleware';
import { requireActiveUser } from '../middleware/activeUser.middleware';
import { authenticate } from '../middleware/auth.middleware';
import {
  uploadCompleteRateLimiter,
  uploadPresignRateLimiter,
  uploadProxyRateLimiter,
} from '../middleware/rateLimit.middleware';
import { singleUploadForPurpose } from '../middleware/upload.middleware';
import { authorizeUploadPurpose } from '../middleware/uploadPurpose.middleware';
import { validateBody, validateParams } from '../middleware/validate.middleware';
import {
  completeUploadSchema,
  presignUploadSchema,
  uploadPurposeParamSchema,
} from '../validators/uploads.validator';

const router = Router();

if (env.upload.directEnabled) {
  router.post(
    '/uploads/presign',
    authenticate,
    uploadPresignRateLimiter,
    requireActiveUser,
    loadAccessSnapshot,
    validateBody(presignUploadSchema),
    authorizeUploadPurpose('body'),
    presign,
  );

  router.post(
    '/uploads/complete',
    authenticate,
    uploadCompleteRateLimiter,
    requireActiveUser,
    validateBody(completeUploadSchema),
    complete,
  );
}

router.post(
  '/uploads/proxy/:purpose',
  authenticate,
  uploadProxyRateLimiter,
  requireActiveUser,
  loadAccessSnapshot,
  validateParams(uploadPurposeParamSchema),
  authorizeUploadPurpose('params'),
  singleUploadForPurpose,
  proxyUpload,
);

export default router;
