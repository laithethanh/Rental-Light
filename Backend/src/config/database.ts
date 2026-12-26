import { Sequelize } from 'sequelize';
import { env } from './env';

const logSql = (sql: string): void => {
  console.debug(`[sequelize] ${sql}`);
};

export const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: env.db.dialect,
  timezone: '+00:00',
  logging: env.db.logging ? logSql : false,
  benchmark: env.db.logging,
  define: {
    charset: 'utf8mb4',
    collate: 'utf8mb4_unicode_ci',
  },
  dialectOptions: {
    charset: 'utf8mb4',
    supportBigNumbers: true,
    allowPublicKeyRetrieval: true,
  },
  pool: {
    max: env.db.pool.max,
    min: env.db.pool.min,
    acquire: env.db.pool.acquireMs,
    idle: env.db.pool.idleMs,
  },
});

// `sequelize` là một object được tạo từ class `Sequelize` bằng `new`.
// Gọi là "instance" để nhấn mạnh object này được tạo từ class nào; vì vậy `sequelize`
// vừa là object, vừa là instance của `Sequelize`. Instance này giữ cấu hình DB và
// quản lý connection pool để toàn bộ ứng dụng dùng chung khi truy vấn database.

export type DatabaseStatus = 'up' | 'down';

export interface DatabaseHealth {
  status: DatabaseStatus;
  latencyMs: number;
  error?: string;
}

const elapsedMs = (startedAt: bigint): number => {
  const milliseconds = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
  return Math.round(milliseconds * 100) / 100;
};

export const connectDatabase = async (): Promise<void> => {
  await sequelize.authenticate();
  console.log(
    `[database] Connected to MySQL "${env.db.name}" at ${env.db.host}:${env.db.port}`,
  );
};

export const checkDatabaseHealth = async (): Promise<DatabaseHealth> => {
  const startedAt = process.hrtime.bigint();

  try {
    await sequelize.query('SELECT 1');
    return { status: 'up', latencyMs: elapsedMs(startedAt) };
  } catch (error) {
    return {
      status: 'down',
      latencyMs: elapsedMs(startedAt),
      error: error instanceof Error ? error.message : 'Unknown database error',
    };
  }
};

export const closeDatabase = async (): Promise<void> => {
  await sequelize.close();
  console.log('[database] Connection pool closed');
};
