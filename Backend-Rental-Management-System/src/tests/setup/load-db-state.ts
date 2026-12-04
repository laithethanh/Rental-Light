import { readFileSync } from 'node:fs';

import {
  testStateFile,
  type TestDatabaseProject,
  type TestDatabaseState,
} from '../helpers/paths';

export const loadTestDatabaseState = (project: TestDatabaseProject): void => {
  const statePath = testStateFile(project);
  let state: TestDatabaseState;

  try {
    state = JSON.parse(readFileSync(statePath, 'utf8')) as TestDatabaseState;
  } catch (error: unknown) {
    throw new Error(
      `[tests] Cannot read test database state at ${statePath}. ` +
        'The MySQL test container global setup did not complete.',
      { cause: error },
    );
  }

  process.env.DB_HOST = state.host;
  process.env.DB_PORT = String(state.port);
  process.env.DB_USER = state.user;
  process.env.DB_PASSWORD = state.password;
  process.env.DB_NAME = state.database;
  process.env.REDIS_URL = state.redisUrl;
  process.env.DB_DIALECT = 'mysql';
  process.env.DB_LOGGING = 'false';
};
