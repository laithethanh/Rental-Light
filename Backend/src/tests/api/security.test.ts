import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { env } from '../../config/env';
import { resetDatabase } from '../helpers/database';
import { createApiClient } from '../helpers/http';

beforeEach(async () => {
  await resetDatabase(sequelize);
});

afterAll(async () => {
  await sequelize.close();
});

describe('rate limiting', () => {
  it('blocks login attempts past the per-IP limit', async () => {
    const client = createApiClient();
    const badLogin = { identifier: '0999000999', password: 'wrong-password' };
    const limit = env.auth.rateLimit.loginMaxPerIp;

    for (let attempt = 0; attempt < limit; attempt += 1) {
      await client.post('/api/auth/login').send(badLogin).expect(401);
    }

    const blocked = await client.post('/api/auth/login').send(badLogin).expect(429);

    expect(blocked.body).toMatchObject({ success: false, code: 'RATE_LIMITED' });
    expect(blocked.headers['retry-after']).toBe(
      String(env.auth.rateLimit.loginWindowMinutes * 60),
    );
  });
});

describe('body parsing', () => {
  it('returns MALFORMED_JSON for invalid JSON', async () => {
    const response = await createApiClient()
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"identifier": ')
      .expect(400);

    expect(response.body.code).toBe('MALFORMED_JSON');
  });

  it('returns PAYLOAD_TOO_LARGE for oversized bodies', async () => {
    const response = await createApiClient()
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ identifier: '0912345678', password: 'x'.repeat(110_000) }))
      .expect(413);

    expect(response.body.code).toBe('PAYLOAD_TOO_LARGE');
  });
});

describe('origin guard', () => {
  it('blocks a cross-site login even behind a trusted IP', async () => {
    const response = await createApiClient()
      .post('/api/auth/login')
      .set('Sec-Fetch-Site', 'cross-site')
      .send({ identifier: '0912345678', password: 'whatever' })
      .expect(403);

    expect(response.body.code).toBe('FORBIDDEN');
  });

  it('allows same-origin clients that omit the Origin header', async () => {
    const response = await createApiClient()
      .post('/api/auth/login')
      .send({ identifier: '0912345678', password: 'whatever' })
      .expect(401);

    expect(response.body.code).toBe('AUTH_INVALID_CREDENTIALS');
  });
});
