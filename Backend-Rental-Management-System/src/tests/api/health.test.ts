import { afterAll, describe, expect, it, vi } from 'vitest';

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

  it('reports a degraded service when the database probe fails', async () => {
    const spy = vi
      .spyOn(sequelize, 'query')
      .mockRejectedValueOnce(new Error('connection lost') as never);

    const response = await client.get('/api/health').expect(503);

    expect(response.body).toMatchObject({
      status: 'degraded',
      checks: { database: { status: 'down' } },
    });
    expect(typeof response.body.checks.database.latencyMs).toBe('number');
    expect(spy).toHaveBeenCalledTimes(1);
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
      code: 'ROUTE_NOT_FOUND',
    });
    expect(response.body.message).not.toContain('/api/nope');
    expect(typeof response.body.requestId).toBe('string');
  });
});
