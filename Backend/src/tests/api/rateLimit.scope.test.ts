import express, { type Application, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import type { Sequelize } from 'sequelize';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sequelize } from '../../config/database';
import { env } from '../../config/env';
import { hashPassword } from '../../services/password.service';
import { resetDatabase } from '../helpers/database';
import {
  createRoleAssignment,
  createUser,
  findRoleId,
  toE164Phone,
} from '../helpers/factories';
import { bearer, loginAs } from '../helpers/http';

const PASSWORD = 'correct-horse-battery';

let passwordHash: string;
let loaded: { app: Application; db: Sequelize } | undefined;

const loadApp = async (vars: Record<string, string>): Promise<Application> => {
  vi.resetModules();

  for (const [key, value] of Object.entries(vars)) {
    vi.stubEnv(key, value);
  }

  const { createApp } = await import('../../app.js');
  const db = await import('../../config/database.js');

  loaded = { app: createApp(), db: db.sequelize };

  return loaded.app;
};

const loadLimiters = async () =>
  import('../../middleware/rateLimit.middleware.js');

interface HarnessOptions {
  withUser?: boolean;
}

const harness = (
  limiter: RequestHandler,
  { withUser = true }: HarnessOptions = {},
): Application => {
  const app = express();

  app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 0) || false);
  app.use(express.json());
  app.use((req, _res, next) => {
    if (withUser) {
      const userId = Number(req.get('x-user-id') ?? '0');

      if (Number.isInteger(userId) && userId > 0) {
        req.auth = { userId, sessionId: 1, tokenId: 'test-token' };
      }
    }

    next();
  });
  app.post('/probe', limiter, (req, res) => {
    res.json({ ok: true, ip: req.ip });
  });
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const shaped = error as {
      statusCode?: number;
      code?: string;
      message?: string;
      retryAfterSeconds?: number;
    };

    if (shaped.statusCode !== undefined && shaped.code !== undefined) {
      if (shaped.retryAfterSeconds !== undefined) {
        res.setHeader('Retry-After', String(shaped.retryAfterSeconds));
      }

      res.status(shaped.statusCode).json({
        success: false,
        code: shaped.code,
        message: shaped.message,
      });
      return;
    }

    res.status(500).json({ success: false, code: 'INTERNAL' });
  });

  return app;
};

beforeEach(async () => {
  await resetDatabase(sequelize);
  passwordHash = await hashPassword(PASSWORD);
});

afterEach(async () => {
  await loaded?.db.close().catch(() => undefined);
  loaded = undefined;
  vi.unstubAllEnvs();
});

afterAll(async () => {
  await sequelize.close();
});

describe('rate limiter key scopes', () => {
  it('isolates the ip scope per client address', async () => {
    await loadApp({ LOGIN_RATE_MAX_PER_IP: '2', TRUST_PROXY: '1' });
    const app = harness((await loadLimiters()).loginRateLimiter);

    await request(app).post('/probe').set('X-Forwarded-For', '10.0.0.1').expect(200);
    await request(app).post('/probe').set('X-Forwarded-For', '10.0.0.1').expect(200);

    const blocked = await request(app)
      .post('/probe')
      .set('X-Forwarded-For', '10.0.0.1')
      .expect(429);
    expect(blocked.body.code).toBe('RATE_LIMITED');

    await request(app).post('/probe').set('X-Forwarded-For', '10.0.0.2').expect(200);
  });

  it('isolates the user scope per account on the same IP', async () => {
    await loadApp({ PASSWORD_CHANGE_RATE_MAX_PER_IP: '2', TRUST_PROXY: '1' });
    const app = harness((await loadLimiters()).changePasswordRateLimiter);

    await request(app).post('/probe').set('X-User-Id', '1').expect(200);
    await request(app).post('/probe').set('X-User-Id', '1').expect(200);
    await request(app).post('/probe').set('X-User-Id', '1').expect(429);
    await request(app).post('/probe').set('X-User-Id', '2').expect(200);
  });

  it('isolates the user-ip scope on both dimensions', async () => {
    await loadApp({ CONTACT_CHANGE_OTP_REQUEST_RATE_MAX: '1', TRUST_PROXY: '1' });
    const app = harness((await loadLimiters()).contactChangeOtpRequestRateLimiter);

    await request(app)
      .post('/probe')
      .set('X-User-Id', '1')
      .set('X-Forwarded-For', '10.0.0.1')
      .expect(200);
    await request(app)
      .post('/probe')
      .set('X-User-Id', '1')
      .set('X-Forwarded-For', '10.0.0.1')
      .expect(429);
    await request(app)
      .post('/probe')
      .set('X-User-Id', '1')
      .set('X-Forwarded-For', '10.0.0.2')
      .expect(200);
    await request(app)
      .post('/probe')
      .set('X-User-Id', '2')
      .set('X-Forwarded-For', '10.0.0.1')
      .expect(200);
  });

  it('normalizes the login identifier before keying', async () => {
    await loadApp({
      LOGIN_IDENTIFIER_RATE_MAX: '2',
      LOGIN_RATE_MAX_PER_IP: '100',
      TRUST_PROXY: '1',
    });
    const app = harness((await loadLimiters()).loginIdentifierRateLimiter);

    await request(app)
      .post('/probe')
      .set('X-Forwarded-For', '10.0.0.1')
      .send({ identifier: 'User@Example.com' })
      .expect(200);
    await request(app)
      .post('/probe')
      .set('X-Forwarded-For', '10.0.0.1')
      .send({ identifier: 'user@example.com' })
      .expect(200);

    const blocked = await request(app)
      .post('/probe')
      .set('X-Forwarded-For', '10.0.0.1')
      .send({ identifier: '  USER@EXAMPLE.COM  ' })
      .expect(429);
    expect(blocked.headers['retry-after']).toBeDefined();

    await request(app)
      .post('/probe')
      .set('X-Forwarded-For', '10.0.0.2')
      .send({ identifier: 'user@example.com' })
      .expect(200);
  });

  it('isolates admin writes per operator on the same IP', async () => {
    await loadApp({ ADMIN_WRITE_RATE_MAX: '1', TRUST_PROXY: '1' });
    const app = harness((await loadLimiters()).adminWriteRateLimiter);

    await request(app).post('/probe').set('X-User-Id', '1').expect(200);
    await request(app).post('/probe').set('X-User-Id', '1').expect(429);
    await request(app).post('/probe').set('X-User-Id', '2').expect(200);
  });
});

describe('rate limiting on public endpoints', () => {
  it('limits OTP requests per IP', async () => {
    const app = await loadApp({ OTP_RATE_MAX_PER_IP: '1', TRUST_PROXY: '1' });

    await request(app)
      .post('/api/auth/otp/request')
      .set('X-Forwarded-For', '10.1.0.1')
      .send({ purpose: 'register', channel: 'sms', phone: '0916000001', email: 'rate-ip-1@example.com' })
      .expect(200);

    const blocked = await request(app)
      .post('/api/auth/otp/request')
      .set('X-Forwarded-For', '10.1.0.1')
      .send({ purpose: 'register', channel: 'sms', phone: '0916000002', email: 'rate-ip-2@example.com' })
      .expect(429);
    expect(blocked.body.code).toBe('RATE_LIMITED');

    await request(app)
      .post('/api/auth/otp/request')
      .set('X-Forwarded-For', '10.1.0.2')
      .send({ purpose: 'register', channel: 'sms', phone: '0916000003', email: 'rate-ip-3@example.com' })
      .expect(200);
  });

  it('limits forgot-password requests per IP', async () => {
    const app = await loadApp({ PASSWORD_FORGOT_RATE_MAX_PER_IP: '1', TRUST_PROXY: '1' });

    await request(app)
      .post('/api/auth/password/forgot')
      .set('X-Forwarded-For', '10.2.0.1')
      .send({ identifier: 'nobody-one@example.com' })
      .expect(200);

    await request(app)
      .post('/api/auth/password/forgot')
      .set('X-Forwarded-For', '10.2.0.1')
      .send({ identifier: 'nobody-two@example.com' })
      .expect(429);

    await request(app)
      .post('/api/auth/password/forgot')
      .set('X-Forwarded-For', '10.2.0.2')
      .send({ identifier: 'nobody-three@example.com' })
      .expect(200);
  });

  it('limits reset-password requests per IP', async () => {
    const app = await loadApp({ PASSWORD_RESET_RATE_MAX_PER_IP: '1', TRUST_PROXY: '1' });

    await request(app)
      .post('/api/auth/password/reset')
      .set('X-Forwarded-For', '10.3.0.1')
      .send({})
      .expect(400);

    const blocked = await request(app)
      .post('/api/auth/password/reset')
      .set('X-Forwarded-For', '10.3.0.1')
      .send({})
      .expect(429);
    expect(blocked.body.code).toBe('RATE_LIMITED');

    await request(app)
      .post('/api/auth/password/reset')
      .set('X-Forwarded-For', '10.3.0.2')
      .send({})
      .expect(400);
  });

  it('ignores spoofed X-Forwarded-For when trust proxy is disabled', async () => {
    const app = await loadApp({ OTP_RATE_MAX_PER_IP: '1', TRUST_PROXY: '0' });

    await request(app)
      .post('/api/auth/otp/request')
      .set('X-Forwarded-For', '10.4.0.1')
      .send({ purpose: 'register', channel: 'sms', phone: '0916000004', email: 'rate-spoof-1@example.com' })
      .expect(200);

    await request(app)
      .post('/api/auth/otp/request')
      .set('X-Forwarded-For', '10.4.0.2')
      .send({ purpose: 'register', channel: 'sms', phone: '0916000005', email: 'rate-spoof-2@example.com' })
      .expect(429);
  });
});

describe('rate limiting on authenticated endpoints', () => {
  it('limits contact OTP requests per user and IP', async () => {
    const app = await loadApp({
      CONTACT_CHANGE_OTP_REQUEST_RATE_MAX: '1',
      TRUST_PROXY: '1',
    });
    const phone = '0917000001';
    await createUser(sequelize, { phone: toE164Phone(phone), password: passwordHash });
    const { accessToken } = await loginAs(phone, PASSWORD);
    const auth = bearer(accessToken);

    await request(app)
      .post('/api/me/contact/change/request-otp')
      .set('Authorization', auth)
      .set('X-Forwarded-For', '10.5.0.1')
      .send({ channel: 'sms', target: '0917000011', currentPassword: PASSWORD })
      .expect(200);

    await request(app)
      .post('/api/me/contact/change/request-otp')
      .set('Authorization', auth)
      .set('X-Forwarded-For', '10.5.0.1')
      .send({ channel: 'sms', target: '0917000012', currentPassword: PASSWORD })
      .expect(429);

    await request(app)
      .post('/api/me/contact/change/request-otp')
      .set('Authorization', auth)
      .set('X-Forwarded-For', '10.5.0.2')
      .send({ channel: 'sms', target: '0917000013', currentPassword: PASSWORD })
      .expect(200);
  });

  it('limits admin writes per operator', async () => {
    const app = await loadApp({ ADMIN_WRITE_RATE_MAX: '1', TRUST_PROXY: '1' });
    const adminRoleId = await findRoleId(sequelize, 'admin');
    const createAdmin = async (phone: string) => {
      const userId = await createUser(sequelize, {
        phone: toE164Phone(phone),
        password: passwordHash,
      });
      await createRoleAssignment(sequelize, {
        userId,
        roleId: adminRoleId,
        scopeType: 'platform',
      });

      return userId;
    };

    const firstAdminPhone = '0917000021';
    const secondAdminPhone = '0917000022';
    await createAdmin(firstAdminPhone);
    await createAdmin(secondAdminPhone);
    const firstTarget = await createUser(sequelize);
    const secondTarget = await createUser(sequelize);
    const thirdTarget = await createUser(sequelize);
    const first = await loginAs(firstAdminPhone, PASSWORD);
    const second = await loginAs(secondAdminPhone, PASSWORD);
    const ip = '10.6.0.1';

    await request(app)
      .patch(`/api/admin/users/${firstTarget}/status`)
      .set('Authorization', bearer(first.accessToken))
      .set('X-Forwarded-For', ip)
      .send({ status: 'locked' })
      .expect(200);

    await request(app)
      .patch(`/api/admin/users/${secondTarget}/status`)
      .set('Authorization', bearer(first.accessToken))
      .set('X-Forwarded-For', ip)
      .send({ status: 'locked' })
      .expect(429);

    await request(app)
      .patch(`/api/admin/users/${thirdTarget}/status`)
      .set('Authorization', bearer(second.accessToken))
      .set('X-Forwarded-For', ip)
      .send({ status: 'locked' })
      .expect(200);
  });
});

describe('rate limit errors', () => {
  it('advertises the retry window', async () => {
    await loadApp({ LOGIN_RATE_MAX_PER_IP: '1', LOGIN_RATE_WINDOW_MINUTES: '10' });
    const app = harness((await loadLimiters()).loginRateLimiter);

    await request(app).post('/probe').expect(200);

    const blocked = await request(app).post('/probe').expect(429);

    expect(blocked.headers['retry-after']).toBe(String(env.auth.rateLimit.loginWindowMinutes * 60));
  });
});
