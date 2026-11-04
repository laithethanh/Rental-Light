import dotenv from 'dotenv';

dotenv.config({ quiet: true });

const toPort = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 && parsed <= 65535 ? parsed : fallback;
};

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: toPort(process.env.PORT, 8000),
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  jsonLimit: process.env.JSON_LIMIT ?? '10mb',
} as const;
