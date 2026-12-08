import type { Request, Response } from 'express';
import { getFileAccessUrl } from '../services/uploads/fileAccess.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';
import type { SignedFileQuery } from '../validators/uploads.validator';

export const getSignedFileUrl = async (req: Request, res: Response): Promise<void> => {
  if (req.auth === undefined) {
    throw appError('UNAUTHENTICATED');
  }

  const query = req.validatedQuery as SignedFileQuery;
  const result = await getFileAccessUrl(req, query);

  ApiResponse.success(res, result, 'Lấy liên kết tệp thành công.', 200);
};
