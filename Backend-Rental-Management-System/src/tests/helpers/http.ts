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
