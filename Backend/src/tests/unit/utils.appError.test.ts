import { describe, expect, it } from 'vitest';
import { AppError, appError } from '../../utils/AppError';

describe('AppError', () => {
  it('tạo lỗi từ mã chuẩn với http status và message mặc định', () => {
    const error = appError('NOT_FOUND');

    expect(error).toBeInstanceOf(AppError);
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('AppError');
    expect(error.success).toBe(false);
    expect(error.statusCode).toBe(404);
    expect(error.code).toBe('NOT_FOUND');
    expect(error.message).toBe('Không tìm thấy dữ liệu.');
    expect(error.details).toBeUndefined();
    expect(error.retryAfterSeconds).toBeUndefined();
  });

  it('cho phép ghi đè message và đính kèm chi tiết', () => {
    const error = appError('VALIDATION_ERROR', {
      message: 'Sai dữ liệu',
      details: [{ path: 'phone', message: 'invalid' }],
      retryAfterSeconds: 30,
    });

    expect(error.message).toBe('Sai dữ liệu');
    expect(error.details).toEqual([{ path: 'phone', message: 'invalid' }]);
    expect(error.retryAfterSeconds).toBe(30);
    expect(error.code).toBe('VALIDATION_ERROR');
  });

  it('giữ nguyên status khi khởi tạo trực tiếp', () => {
    const error = new AppError(418, 'teapot');

    expect(error.statusCode).toBe(418);
    expect(error.message).toBe('teapot');
    expect(error.code).toBeUndefined();
  });
});
