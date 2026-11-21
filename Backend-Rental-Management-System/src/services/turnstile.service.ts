import { env } from '../config/env';
import { appError } from '../utils/AppError';

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

interface TurnstileVerifyResponse {
  success: boolean;
  hostname?: string;
  'error-codes'?: string[];
}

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
    throw appError('CAPTCHA_FAILED');
  }

  if (!response.ok) {
    throw appError('CAPTCHA_FAILED');
  }

  let result: unknown;

  try {
    result = await response.json();
  } catch {
    throw appError('CAPTCHA_FAILED');
  }

  if (typeof result !== 'object' || result === null) {
    throw appError('CAPTCHA_FAILED');
  }

  const payload = result as Partial<TurnstileVerifyResponse>;

  if (typeof payload.success !== 'boolean') {
    throw appError('CAPTCHA_FAILED');
  }

  if (!payload.success) {
    const details = Array.isArray(payload['error-codes'])
      ? payload['error-codes'].filter((code): code is string => typeof code === 'string')
      : [];

    throw appError('CAPTCHA_FAILED', { details });
  }

  if (
    env.turnstile.expectedHostname !== '' &&
    payload.hostname !== env.turnstile.expectedHostname
  ) {
    throw appError('CAPTCHA_FAILED');
  }
};
