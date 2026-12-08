import type { Request, Response } from 'express';
import { completeUpload } from '../services/uploads/complete.service';
import { presignUpload } from '../services/uploads/presign.service';
import { uploadMediaThroughServer } from '../services/uploads/proxyUpload.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import type {
  CompleteUploadBody,
  PresignUploadInput,
  UploadPurposeParams,
} from '../validators/uploads.validator';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  return req.auth;
};

export const presign = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as PresignUploadInput;
  const result = await presignUpload(auth.userId, payload);

  ApiResponse.success(res, result, 'Tạo yêu cầu tải tệp thành công.', 200);
};

export const complete = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const payload = req.body as CompleteUploadBody;
  const result = await completeUpload(auth.userId, payload);

  ApiResponse.success(res, result, 'Xác nhận tải tệp thành công.', 200);
};

export const proxyUpload = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const { purpose } = req.params as UploadPurposeParams;

  if (req.file === undefined) {
    throw appError('VALIDATION_ERROR', {
      details: [{ field: 'file', message: 'Vui lòng chọn một tệp để tải lên.' }],
    });
  }

  const result = await uploadMediaThroughServer(auth.userId, purpose, req.file);

  ApiResponse.success(res, result, 'Tải tệp thành công.', 201);
};
