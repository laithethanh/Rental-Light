import { appError } from './AppError';

const MAX_IDEMPOTENCY_KEY_LENGTH = 64;

export const normalizeIdempotencyKey = (
  rawIdempotencyKey: string,
  headerName = 'Idempotency-Key',
): string => {
  const idempotencyKey = rawIdempotencyKey.trim();

  if (idempotencyKey.length === 0) {
    throw appError('IDEMPOTENCY_KEY_REQUIRED');
  }

  if (idempotencyKey.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
    throw appError('VALIDATION_ERROR', {
      details: [
        { path: headerName, message: `Khóa tối đa ${MAX_IDEMPOTENCY_KEY_LENGTH} ký tự.` },
      ],
    });
  }

  return idempotencyKey;
};
