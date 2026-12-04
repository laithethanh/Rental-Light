import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { MySqlContainer, type StartedMySqlContainer } from '@testcontainers/mysql';
import {
  GenericContainer,
  Wait,
  type StartedTestContainer,
} from 'testcontainers';

import {
  databaseFiles,
  testStateDir,
  testStateFile,
  type TestDatabaseProject,
  type TestDatabaseState,
} from '../helpers/paths';
import { applySqlFile, createSqlConnection } from '../helpers/sql';

const DEFAULT_MYSQL_IMAGE = 'mysql:8.0';
const TEST_DATABASE = 'rental_management_system_test';
const TEST_USER = 'rms_test';
const TEST_PASSWORD = 'rms_test_password';
const ROOT_PASSWORD = 'rms_root_password';
const STARTUP_TIMEOUT_MS = 180_000;
const DEFAULT_REDIS_IMAGE = 'redis:7-alpine';

const containers = new Map<TestDatabaseProject, StartedMySqlContainer>();
const redisContainers = new Map<TestDatabaseProject, StartedTestContainer>();

const createContainer = (): MySqlContainer =>
  new MySqlContainer(process.env.RMS_MYSQL_IMAGE ?? DEFAULT_MYSQL_IMAGE)
    .withDatabase(TEST_DATABASE)
    .withUsername(TEST_USER)
    .withUserPassword(TEST_PASSWORD)
    .withRootPassword(ROOT_PASSWORD)
    .withCommand([
      '--character-set-server=utf8mb4',
      '--collation-server=utf8mb4_unicode_ci',
      '--default-time-zone=+00:00',
      // The test schema creates triggers. Without SUPER, a non-root user cannot
      // create them while binary logging is enabled.
      '--skip-log-bin',
    ])
    .withStartupTimeout(STARTUP_TIMEOUT_MS);

const createRedisContainer = () =>
  new GenericContainer(process.env.RMS_REDIS_IMAGE ?? DEFAULT_REDIS_IMAGE)
    .withExposedPorts(6379)
    .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
    .withStartupTimeout(STARTUP_TIMEOUT_MS);

const prepareDatabase = async (container: StartedMySqlContainer): Promise<void> => {
  const connection = await createSqlConnection({
    host: container.getHost(),
    port: container.getPort(),
    user: container.getUsername(),
    password: container.getUserPassword(),
    database: container.getDatabase(),
  });

  try {
    await applySqlFile(connection, databaseFiles.schema, { skipDatabaseStatements: true });
    await applySqlFile(connection, databaseFiles.triggers);
    await applySqlFile(connection, databaseFiles.seed);
  } finally {
    await connection.end();
  }
};

const writeState = (
  project: TestDatabaseProject,
  container: StartedMySqlContainer,
  redisContainer: StartedTestContainer,
): void => {
  mkdirSync(testStateDir, { recursive: true });

  const state: TestDatabaseState = {
    project,
    host: container.getHost(),
    port: container.getPort(),
    user: container.getUsername(),
    password: container.getUserPassword(),
    database: container.getDatabase(),
    redisUrl: `redis://${redisContainer.getHost()}:${redisContainer.getMappedPort(6379)}/0`,
  };

  writeFileSync(testStateFile(project), JSON.stringify(state, null, 2), 'utf8');
};

const stopContainer = async (container: StartedMySqlContainer): Promise<void> => {
  await container.stop().catch((error: unknown) => {
    console.warn(
      `[tests] Failed to stop MySQL container: ${
        error instanceof Error ? error.message : String(error)
      }`,
    );
  });
};

export const startTestDatabase = async (
  project: TestDatabaseProject,
): Promise<void> => {
  if (containers.has(project) && redisContainers.has(project)) {
    return;
  }

  let container: StartedMySqlContainer | undefined;
  let redisContainer: StartedTestContainer | undefined;

  try {
    container = await createContainer().start();
  } catch (error: unknown) {
    throw new Error(
      '[tests] Cannot start the MySQL test container. Make sure Docker is running ' +
        `(RMS_MYSQL_IMAGE=${process.env.RMS_MYSQL_IMAGE ?? DEFAULT_MYSQL_IMAGE}).`,
      { cause: error },
    );
  }

  try {
    try {
      redisContainer = await createRedisContainer().start();
    } catch (error: unknown) {
      throw new Error(
        '[tests] Cannot start the Redis test container. Make sure Docker is running ' +
          `(RMS_REDIS_IMAGE=${process.env.RMS_REDIS_IMAGE ?? DEFAULT_REDIS_IMAGE}).`,
        { cause: error },
      );
    }

    await prepareDatabase(container);
    writeState(project, container, redisContainer);
    containers.set(project, container);
    redisContainers.set(project, redisContainer);
  } catch (error: unknown) {
    if (redisContainer !== undefined) await redisContainer.stop().catch(() => undefined);
    await stopContainer(container);
    throw error;
  }
};

export const stopTestDatabase = async (
  project: TestDatabaseProject,
): Promise<void> => {
  const container = containers.get(project);
  const redisContainer = redisContainers.get(project);
  containers.delete(project);
  redisContainers.delete(project);

  rmSync(testStateFile(project), { force: true });

  if (container !== undefined) {
    await stopContainer(container);
  }
  if (redisContainer !== undefined) {
    await redisContainer.stop().catch((error: unknown) => {
      console.warn(
        `[tests] Failed to stop Redis container: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    });
  }
};
