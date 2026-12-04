import type { NextFunction, Request, Response } from 'express';
import {
  canUploadPurpose,
  isUploadPurposeKnown,
} from '../services/uploads/uploadPurposeAccess';
import { appError } from '../utils/AppError';

const readPurpose = (req: Request, source: 'body' | 'params'): unknown =>
  source === 'params' ? req.params.purpose : (req.body as { purpose?: unknown }).purpose;

export const authorizeUploadPurpose =
  (source: 'body' | 'params') =>
  (req: Request, _res: Response, next: NextFunction): void => {
    const purpose = readPurpose(req, source);

    if (typeof purpose !== 'string') {
      next(appError('UPLOAD_PURPOSE_INVALID'));
      return;
    }

    if (!isUploadPurposeKnown(purpose)) {
      next(appError('UPLOAD_PURPOSE_INVALID'));
      return;
    }

    if (req.rbac === undefined) {
      next(appError('UNAUTHENTICATED'));
      return;
    }

    if (!canUploadPurpose(req.rbac, purpose)) {
      next(appError('FORBIDDEN'));
      return;
    }

    next();
  };
