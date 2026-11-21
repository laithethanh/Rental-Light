import type { Application } from 'express';
import request from 'supertest';

import '../../models';
import { createApp } from '../../app';

/**
 * Builds a fresh Express app without opening a listening socket.
 * Supertest drives the app in-process and returns the real HTTP response.
 */
export const createTestApp = (): Application => createApp();

export const createApiClient = () => request(createTestApp());

/**
 * Client that keeps the refresh-token cookie between calls, like a browser.
 */
export const createApiAgent = () => request.agent(createTestApp());

export const bearer = (accessToken: string) => `Bearer ${accessToken}`;

export const cookiePairOf = (response: { headers: Record<string, unknown> }): string => {
  const header = response.headers['set-cookie'];
  const cookies = Array.isArray(header) ? header : [String(header)];

  return String(cookies[0]).split(';')[0];
};

export const loginAs = async (
  identifier: string,
  password: string,
): Promise<{ agent: ReturnType<typeof createApiAgent>; accessToken: string; cookie: string }> => {
  const agent = createApiAgent();
  const response = await agent
    .post('/api/auth/login')
    .send({ identifier, password })
    .expect(200);

  return {
    agent,
    accessToken: response.body.data.tokens.accessToken as string,
    cookie: cookiePairOf(response),
  };
};


