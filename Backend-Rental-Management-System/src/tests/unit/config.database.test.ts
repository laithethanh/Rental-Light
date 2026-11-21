import { describe, expect, it, vi } from 'vitest';
import {
  checkDatabaseHealth,
  closeDatabase,
  connectDatabase,
  sequelize,
} from '../../config/database';

describe('Database config', () => {
  it('báo trạng thái up khi truy vấn thành công', async () => {
    vi.spyOn(sequelize, 'query').mockResolvedValue([[], 1] as never);

    const health = await checkDatabaseHealth();

    expect(health.status).toBe('up');
    expect(health.error).toBeUndefined();
    expect(health.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('báo trạng thái down kèm thông điệp lỗi', async () => {
    vi.spyOn(sequelize, 'query').mockRejectedValue(new Error('connection refused'));

    const health = await checkDatabaseHealth();

    expect(health.status).toBe('down');
    expect(health.error).toBe('connection refused');
  });

  it('dùng thông điệp mặc định khi lỗi không phải Error', async () => {
    vi.spyOn(sequelize, 'query').mockRejectedValue('boom');

    const health = await checkDatabaseHealth();

    expect(health.status).toBe('down');
    expect(health.error).toBe('Unknown database error');
  });

  it('kết nối và đóng pool', async () => {
    const authenticateSpy = vi
      .spyOn(sequelize, 'authenticate')
      .mockResolvedValue(undefined);
    const closeSpy = vi.spyOn(sequelize, 'close').mockResolvedValue(undefined);
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await connectDatabase();
    await closeDatabase();

    expect(authenticateSpy).toHaveBeenCalledOnce();
    expect(closeSpy).toHaveBeenCalledOnce();
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('[database] Connected'));
    expect(logSpy).toHaveBeenCalledWith('[database] Connection pool closed');
  });
});
