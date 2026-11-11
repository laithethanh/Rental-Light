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
  } catch (error) {
    console.error('[turnstile] Siteverify request failed', error);
    throw appError('CAPTCHA_FAILED');
  }

  if (!response.ok) {
    throw appError('CAPTCHA_FAILED');
  }

  const result = (await response.json()) as TurnstileVerifyResponse;

  if (!result.success) {
    throw appError('CAPTCHA_FAILED', {
      details: result['error-codes'] ?? [],
    });
  }

  if (
    env.turnstile.expectedHostname !== '' &&
    result.hostname !== env.turnstile.expectedHostname
  ) {
    throw appError('CAPTCHA_FAILED');
  }
};
