import { AsyncLocalStorage } from 'node:async_hooks';

interface RequestLogContext {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestLogContext>();

export const runWithRequestLogContext = <T>(
  requestId: string,
  callback: () => T,
): T => storage.run({ requestId }, callback);

export const getRequestLogContext = (): RequestLogContext | undefined => storage.getStore();
