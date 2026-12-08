import { describe, expect, it } from 'vitest';
import { Semaphore } from '../../utils/semaphore';

const waitForTurn = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe('Semaphore', () => {
  it('rejects invalid concurrency limits', () => {
    expect(() => new Semaphore(0)).toThrow('Semaphore max must be a positive integer');
    expect(() => new Semaphore(1.5)).toThrow('Semaphore max must be a positive integer');
  });

  it('limits the number of tasks running at once', async () => {
    const semaphore = new Semaphore(2);
    let running = 0;
    let peak = 0;

    const task = async (): Promise<void> => {
      running += 1;
      peak = Math.max(peak, running);
      await waitForTurn();
      running -= 1;
    };

    await Promise.all([
      semaphore.run(task),
      semaphore.run(task),
      semaphore.run(task),
      semaphore.run(task),
    ]);

    expect(peak).toBe(2);
  });

  it('releases the slot when a task throws', async () => {
    const semaphore = new Semaphore(1);

    await expect(
      semaphore.run(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    await expect(semaphore.run(async () => 'ok')).resolves.toBe('ok');
  });
});
