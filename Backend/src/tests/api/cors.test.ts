import type { Application } from 'express';
import type { Sequelize } from 'sequelize';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';

let loaded: { app: Application; db: Sequelize } | undefined;

const loadApp = async (env: Record<string, string>): Promise<Application> => {
  vi.resetModules();

  for (const [key, value] of Object.entries(env)) {
    vi.stubEnv(key, value);
  }

  const { createApp } = await import('../../app.js');
  const { sequelize } = await import('../../config/database.js');

  loaded = { app: createApp(), db: sequelize };

  return loaded.app;
};

afterEach(async () => {
  await loaded?.db.close().catch(() => undefined);
  loaded = undefined;
  vi.unstubAllEnvs();
});

describe('CORS middleware', () => {
  it('answers a wildcard origin without credentials', async () => {
    const app = await loadApp({ CORS_ORIGIN: '*', CORS_CREDENTIALS: 'true' });

    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://anywhere.example')
      .expect(200);

    expect(response.headers['access-control-allow-origin']).toBe('*');
    expect(response.headers['access-control-allow-credentials']).toBeUndefined();
    expect(response.headers.vary ?? '').not.toMatch(/origin/i);
  });

  it('grants credentials to an allowed origin and varies by origin', async () => {
    const app = await loadApp({
      CORS_ORIGIN: 'https://app.example.com',
      CORS_CREDENTIALS: 'true',
    });

    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://app.example.com')
      .expect(200);

    expect(response.headers['access-control-allow-origin']).toBe('https://app.example.com');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
    expect(response.headers.vary).toMatch(/origin/i);
  });

  it('never advertises a foreign origin', async () => {
    const app = await loadApp({
      CORS_ORIGIN: 'https://app.example.com',
      CORS_CREDENTIALS: 'true',
    });

    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://evil.example')
      .expect(200);

    expect(response.headers['access-control-allow-origin']).toBe('https://app.example.com');
  });

  it('omits credentials when they are disabled', async () => {
    const app = await loadApp({
      CORS_ORIGIN: 'https://app.example.com',
      CORS_CREDENTIALS: 'false',
    });

    const response = await request(app)
      .get('/api/health')
      .set('Origin', 'https://app.example.com')
      .expect(200);

    expect(response.headers['access-control-allow-origin']).toBe('https://app.example.com');
    expect(response.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('answers preflight requests for an allowed origin', async () => {
    const app = await loadApp({
      CORS_ORIGIN: 'https://app.example.com',
      CORS_CREDENTIALS: 'true',
    });

    const response = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'https://app.example.com')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type, authorization')
      .expect(204);

    expect(response.headers['access-control-allow-origin']).toBe('https://app.example.com');
    expect(response.headers['access-control-allow-credentials']).toBe('true');
    expect(response.headers['access-control-allow-methods']).toMatch(/POST/);
    expect(response.headers['access-control-allow-headers']).toMatch(/content-type/i);
    expect(response.headers['access-control-allow-headers']).toMatch(/authorization/i);
    expect(response.headers.vary).toMatch(/origin/i);
  });

  it('never advertises a foreign origin on preflight', async () => {
    const app = await loadApp({
      CORS_ORIGIN: 'https://app.example.com',
      CORS_CREDENTIALS: 'true',
    });

    const response = await request(app)
      .options('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);

    expect(response.headers['access-control-allow-origin']).toBe('https://app.example.com');
  });
});
