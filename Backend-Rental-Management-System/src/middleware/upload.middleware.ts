import { mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import multer, { MulterError } from 'multer';
import { env } from '../config/env';
import { getUploadPolicy, normalizeMimeType } from '../services/uploads/upload.policy';
import { appError } from '../utils/AppError';

mkdirSync(env.upload.tmpDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => {
    callback(null, env.upload.tmpDir);
  },
  filename: (_req, _file, callback) => {
    callback(null, randomUUID());
  },
});

const mapMulterError = (error: MulterError) => {
  switch (error.code) {
    case 'LIMIT_FILE_SIZE':
      return appError('UPLOAD_TOO_LARGE');
    case 'LIMIT_FILE_COUNT':
      return appError('UPLOAD_LIMIT_REACHED');
    case 'LIMIT_UNEXPECTED_FILE':
      return appError('VALIDATION_ERROR', {
        details: [{ field: 'file', message: 'Tên trường tệp không hợp lệ.' }],
      });
    case 'LIMIT_PART_COUNT':
    case 'LIMIT_FIELD_COUNT':
    case 'LIMIT_FIELD_KEY':
    case 'LIMIT_FIELD_VALUE':
      return appError('VALIDATION_ERROR', {
        details: [{ field: 'file', message: 'Yêu cầu chỉ được chứa một tệp.' }],
      });
    default:
      return appError('VALIDATION_ERROR');
  }
};

export const singleUploadForPurpose = (
  req: Request,
  res: Response,
  next: NextFunction,
): void => {
  let policy: ReturnType<typeof getUploadPolicy>;

  try {
    policy = getUploadPolicy(req.params.purpose as never);
  } catch (error: unknown) {
    next(error);
    return;
  }

  const upload = multer({
    storage,
    limits: {
      fileSize: Math.min(policy.maxBytes, env.upload.maxInputBytes),
      files: 1,
      fields: 0,
      parts: 1,
      fieldNameSize: 100,
      fieldSize: 1024,
    },
    fileFilter: (_req, file, callback) => {
      if (!policy.allowedMimes.includes(normalizeMimeType(file.mimetype))) {
        callback(appError('UPLOAD_TYPE_NOT_ALLOWED'));
        return;
      }

      callback(null, true);
    },
  });

  upload.single('file')(req, res, (error: unknown) => {
    if (error === undefined || error === null) {
      next();
      return;
    }

    if (error instanceof MulterError) {
      next(mapMulterError(error));
      return;
    }

    next(error);
  });
};
