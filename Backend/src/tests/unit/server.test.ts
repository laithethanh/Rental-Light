import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  connect: vi.fn(),
  connectRedis: vi.fn(),
  closeDb: vi.fn(),
  closeRedis: vi.fn(),
  listen: vi.fn(),
  closeServer: vi.fn(),
  order: [] as string[],
  timeoutCallbacks: [] as Array<() => void>,
}));

vi.mock('../../models', () => ({}));
vi.mock('../../app', () => ({
  createApp: () => ({ listen: state.listen }),
}));
vi.mock('../../config/appConfig', () => ({
  appConfig: { port: 43123 },
}));
vi.mock('../../config/database', () => ({
  connectDatabase: state.connect,
  closeDatabase: state.closeDb,
}));
vi.mock('../../config/redis', () => ({
  connectRedis: state.connectRedis,
  closeRedis: state.closeRedis,
}));
vi.mock('../../services/media/media.cleanup', () => ({
  startMediaCleanup: vi.fn(),
  stopMediaCleanup: vi.fn(),
}));
vi.mock('../../services/viewCount.service', () => ({
  startViewCountJob: vi.fn(),
  stopViewCountJob: vi.fn(),
}));
vi.mock('../../services/rentalRequest.service', () => ({
  startRentalRequestExpiryJob: vi.fn(),
  stopRentalRequestExpiryJob: vi.fn(),
}));
vi.mock('../../services/deposit.service', () => ({
  startDepositExpiryJob: vi.fn(),
  stopDepositExpiryJob: vi.fn(),
}));
vi.mock('../../services/contract.service', () => ({
  startContractExpiryJob: vi.fn(),
  stopContractExpiryJob: vi.fn(),
}));
vi.mock('../../services/payment.service', () => ({
  startPaymentReminderJob: vi.fn(),
  stopPaymentReminderJob: vi.fn(),
}));
vi.mock('../../services/listingJobs.service', () => ({
  startListingJobs: vi.fn(),
  stopListingJobs: vi.fn(),
}));
vi.mock('../../services/platformJobs.service', () => ({
  startPlatformJobs: vi.fn(),
  stopPlatformJobs: vi.fn(),
}));
vi.mock('../../services/subscriptionJobs.service', () => ({
  startSubscriptionJobs: vi.fn(),
  stopSubscriptionJobs: vi.fn(),
}));
vi.mock('../../jobs/notificationDelivery.worker', () => ({
  startNotificationDeliveryWorker: vi.fn(),
  stopNotificationDeliveryWorker: vi.fn(),
}));

type SignalHandler = (signal: NodeJS.Signals) => void;

describe('server lifecycle', () => {
  let exitSpy: ReturnType<typeof vi.spyOn>;
  let onSpy: ReturnType<typeof vi.spyOn>;
  let timerSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let logSpy: ReturnType<typeof vi.spyOn>;

  const loadServer = async (): Promise<void> => {
    await import('../../server.js');
    await vi.waitFor(() => expect(state.connect).toHaveBeenCalled());
  };

  const handlerFor = (signal: NodeJS.Signals): SignalHandler => {
    const call = onSpy.mock.calls.find((candidate: unknown[]) => candidate[0] === signal);
    expect(call).toBeDefined();
    return call?.[1] as SignalHandler;
  };

  const loggedText = (): string =>
    [...errorSpy.mock.calls, ...logSpy.mock.calls].flat().join(' ');

  beforeEach(() => {
    vi.resetModules();
    state.order.length = 0;
    state.timeoutCallbacks.length = 0;

    state.connect.mockReset().mockImplementation(async () => {
      state.order.push('connect');
    });
    state.connectRedis.mockReset().mockImplementation(async () => {
      state.order.push('connectRedis');
    });
    state.closeDb.mockReset().mockImplementation(async () => {
      state.order.push('closeDb');
    });
    state.closeRedis.mockReset().mockImplementation(async () => {
      state.order.push('closeRedis');
    });
    state.listen.mockReset().mockImplementation((_port: number, callback?: () => void) => {
      state.order.push('listen');
      callback?.();
      return { close: state.closeServer } as unknown as never;
    });
    state.closeServer.mockReset().mockImplementation((callback?: (error?: Error) => void) => {
      state.order.push('closeServer');
      callback?.();
    });

    exitSpy = vi.spyOn(process, 'exit').mockImplementation(((code?: number) => {
      state.order.push(`exit:${code}`);
      return undefined as never;
    }) as never);
    onSpy = vi.spyOn(process, 'on').mockImplementation(((event: unknown) => {
      state.order.push(`on:${String(event)}`);
      return process;
    }) as never);
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    const originalSetTimeout = globalThis.setTimeout;
    timerSpy = vi.spyOn(globalThis, 'setTimeout').mockImplementation((
      (callback: () => void, ms?: number, ...args: unknown[]) => {
        if (ms === 10_000) {
          state.timeoutCallbacks.push(callback);
          return { unref: () => undefined } as unknown as NodeJS.Timeout;
        }
        return originalSetTimeout(callback, ms, ...args);
      }
    ) as typeof setTimeout);
  });

  afterEach(() => {
    timerSpy.mockRestore();
  });

  it('exits with code 1 when the database cannot connect at startup', async () => {
    state.connect.mockRejectedValueOnce(new Error('database unavailable'));

    await loadServer();
    await vi.waitFor(() => expect(exitSpy).toHaveBeenCalledWith(1));

    expect(state.listen).not.toHaveBeenCalled();
    expect(onSpy).not.toHaveBeenCalled();
    expect(loggedText()).toContain('database unavailable');
  });

  it('starts listening and registers both shutdown signals', async () => {
    await loadServer();

    await vi.waitFor(() =>
      expect(state.listen).toHaveBeenCalledWith(43123, expect.any(Function)),
    );
    expect(onSpy.mock.calls.map((candidate: unknown[]) => candidate[0])).toEqual(
      expect.arrayContaining(['SIGINT', 'SIGTERM']),
    );
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('does not start listening when Redis is unavailable', async () => {
    state.connectRedis.mockRejectedValueOnce(new Error('redis unavailable'));

    await loadServer();
    await vi.waitFor(() => expect(exitSpy).toHaveBeenCalledWith(1));

    expect(state.listen).not.toHaveBeenCalled();
    expect(loggedText()).toContain('redis unavailable');
  });

  it('closes the HTTP server then the database pool on SIGINT', async () => {
    await loadServer();

    handlerFor('SIGINT')('SIGINT');
    await vi.waitFor(() => expect(exitSpy).toHaveBeenCalledWith(0));

    expect(state.order).toEqual([
      'connect',
      'connectRedis',
      'listen',
      'on:SIGINT',
      'on:SIGTERM',
      'closeServer',
      'closeRedis',
      'closeDb',
      'exit:0',
    ]);
  });

  it('closes the HTTP server then the database pool on SIGTERM', async () => {
    await loadServer();

    handlerFor('SIGTERM')('SIGTERM');
    await vi.waitFor(() => expect(exitSpy).toHaveBeenCalledWith(0));

    expect(state.closeServer).toHaveBeenCalledOnce();
    expect(state.closeRedis).toHaveBeenCalledOnce();
    expect(state.closeDb).toHaveBeenCalledOnce();
    expect(state.order.indexOf('closeServer')).toBeLessThan(state.order.indexOf('closeRedis'));
    expect(state.order.indexOf('closeServer')).toBeLessThan(state.order.indexOf('closeDb'));
  });

  it('exits with code 1 when HTTP close fails', async () => {
    state.closeServer.mockImplementationOnce((callback?: (error?: Error) => void) => {
      state.order.push('closeServer');
      callback?.(new Error('http close failed'));
    });
    await loadServer();

    handlerFor('SIGINT')('SIGINT');
    await vi.waitFor(() => expect(exitSpy).toHaveBeenCalledWith(1));

    expect(exitSpy.mock.calls[0]?.[0]).toBe(1);
    expect(state.order.indexOf('exit:1')).toBeLessThan(state.order.indexOf('closeDb'));
    expect(loggedText()).toContain('http close failed');
  });

  it('exits with code 1 when the database pool close fails', async () => {
    state.closeDb.mockRejectedValueOnce(new Error('pool close failed'));
    await loadServer();

    handlerFor('SIGTERM')('SIGTERM');
    await vi.waitFor(() => expect(exitSpy).toHaveBeenCalledWith(1));

    expect(loggedText()).toContain('pool close failed');
  });

  it('forces exit after the shutdown timeout', async () => {
    state.closeServer.mockImplementation(() => {
      state.order.push('closeServer');
    });
    await loadServer();

    handlerFor('SIGINT')('SIGINT');
    expect(state.timeoutCallbacks).toHaveLength(1);

    state.timeoutCallbacks[0]?.();
    expect(exitSpy).toHaveBeenCalledWith(1);
    expect(state.closeDb).not.toHaveBeenCalled();
    expect(loggedText()).toContain('Graceful shutdown timed out');
  });

  it('ignores repeated shutdown signals', async () => {
    await loadServer();

    handlerFor('SIGINT')('SIGINT');
    handlerFor('SIGTERM')('SIGTERM');
    await vi.waitFor(() => expect(exitSpy).toHaveBeenCalledWith(0));

    expect(state.closeServer).toHaveBeenCalledOnce();
    expect(state.closeRedis).toHaveBeenCalledOnce();
    expect(state.closeDb).toHaveBeenCalledOnce();
    expect(exitSpy).toHaveBeenCalledOnce();
    expect(state.timeoutCallbacks).toHaveLength(1);
  });
});
