import { env } from '../config/env';
import { appError } from '../utils/AppError';
import { logger } from '../utils/logger';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

interface TurnstileVerifyResponse {
  success: boolean;
  hostname?: string;
}

type TurnstileFailureReason =
  | 'network_error'
  | 'http_error'
  | 'invalid_response'
  | 'rejected'
  | 'hostname_mismatch';

const logTurnstileFailure = (
  reason: TurnstileFailureReason,
  httpStatus?: number,
  level: 'warn' | 'error' = 'error',
): void => {
  logger[level]('turnstile_verification_failed', {
    provider: 'cloudflare_turnstile',
    operation: 'verify',
    reason,
    ...(httpStatus !== undefined ? { httpStatus } : {}),
  });
};

export const verifyTurnstileToken = async (
  token: string,
  remoteIp?: string,
): Promise<void> => {
  if (!env.turnstile.enabled) {
    return;
  }

  if (token === '') {
    throw appError('CAPTCHA_REQUIRED');
  }

  const body = new URLSearchParams({
    secret: env.turnstile.secretKey,
    response: token,
  });

  if (remoteIp !== undefined) {
    body.set('remoteip', remoteIp);
  }

  let response: Response;

  try {
    response = await fetch(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    logTurnstileFailure('network_error');
    throw appError('CAPTCHA_FAILED');
  }

  if (!response.ok) {
    logTurnstileFailure('http_error', response.status);
    throw appError('CAPTCHA_FAILED');
  }

  let result: unknown;

  try {
    result = await response.json();
  } catch {
    logTurnstileFailure('invalid_response');
    throw appError('CAPTCHA_FAILED');
  }

  if (typeof result !== 'object' || result === null) {
    logTurnstileFailure('invalid_response');
    throw appError('CAPTCHA_FAILED');
  }

  const payload = result as Partial<TurnstileVerifyResponse>;

  if (typeof payload.success !== 'boolean') {
    logTurnstileFailure('invalid_response');
    throw appError('CAPTCHA_FAILED');
  }

  if (!payload.success) {
    logTurnstileFailure('rejected', undefined, 'warn');
    throw appError('CAPTCHA_FAILED');
  }

  if (env.turnstile.expectedHostnames.length > 0) {
    const hostname = payload.hostname?.toLowerCase();

    if (hostname === undefined || !env.turnstile.expectedHostnames.includes(hostname)) {
      logTurnstileFailure('hostname_mismatch', undefined, 'warn');
      throw appError('CAPTCHA_FAILED');
    }
  }
};
