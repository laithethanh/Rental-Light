import { afterAll, describe, expect, it } from 'vitest';

import { sequelize } from '../../config/database';
import { createApiClient } from '../helpers/http';

const client = createApiClient();

describe('GET /api/health', () => {
  afterAll(async () => {
    await sequelize.close();
  });

  it('reports the service and database as healthy', async () => {
    const response = await client.get('/api/health').expect(200);

    expect(response.body).toMatchObject({
      status: 'ok',
      checks: {
        database: { status: 'up' },
      },
    });
    expect(typeof response.body.timestamp).toBe('string');
    expect(typeof response.body.uptime).toBe('number');
    expect(typeof response.body.checks.database.latencyMs).toBe('number');
  });

  it('echoes a valid X-Request-Id and replaces an invalid one', async () => {
    const echoed = await client
      .get('/api/health')
      .set('X-Request-Id', 'test-request-id-1234')
      .expect(200);

    expect(echoed.headers['x-request-id']).toBe('test-request-id-1234');

    const replaced = await client
      .get('/api/health')
      .set('X-Request-Id', 'bad id')
      .expect(200);

    expect(replaced.headers['x-request-id']).not.toBe('bad id');
    expect(replaced.headers['x-request-id']).toMatch(/^[A-Za-z0-9._-]{8,128}$/);
  });

  it('returns a structured 404 for unknown routes', async () => {
    const response = await client.get('/api/nope').expect(404);

    expect(response.body).toMatchObject({
      success: false,
      message: 'Route GET /api/nope not found',
    });
    expect(typeof response.body.requestId).toBe('string');
  });
});
