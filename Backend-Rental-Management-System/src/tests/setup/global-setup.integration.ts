import { startTestDatabase, stopTestDatabase } from './database-container';

export const setup = async (): Promise<void> => {
  await startTestDatabase('integration');
};

export const teardown = async (): Promise<void> => {
  await stopTestDatabase('integration');
};
