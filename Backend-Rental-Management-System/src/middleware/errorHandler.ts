import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError';

export const errorHandler = (
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  // xử lý những lỗi nghiệp vụ biết trước(những lỗi có thể cho client biết), nếu gọi AppError thì sẽ chạy vào đây
  if (error instanceof AppError) {
    res.status(error.statusCode).json({
      success: error.success,
      message: error.message,
    });
    return;
  }
  // xử lý những lỗi không muốn cho client biết, sử dụng ví dụ như throw new Error() thì sẽ chạy vào đây
  console.error(error);
  res.status(500).json({
    success: false,
    message: 'Internal Server Error',
  });
};
