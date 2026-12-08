import { resolve } from 'node:path';

export type TestDatabaseProject = 'integration' | 'api';

export interface TestDatabaseState {
  project: TestDatabaseProject;
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  redisUrl: string;
}

const backendRoot = process.cwd();

export const databaseRootDir = resolve(
  process.env.RMS_DATABASE_DIR ?? resolve(backendRoot, '..', 'Database'),
);

export const testStateDir = resolve(backendRoot, 'src', 'tests', '.tmp');

export const testStateFile = (project: TestDatabaseProject): string =>
  resolve(testStateDir, `db-${project}.json`);

export const databaseFiles = {
  schema: resolve(databaseRootDir, 'schema', 'schema.sql'),
  triggers: resolve(databaseRootDir, 'trigger', 'trigger.sql'),
  seed: resolve(databaseRootDir, 'seed', 'seed.sql'),
} as const;
