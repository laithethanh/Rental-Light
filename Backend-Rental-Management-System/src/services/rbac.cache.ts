export interface AccessSnapshotCache<T> {
  get(userId: number): Promise<T>;
  invalidate(userId: number): void;
  clear(): void;
}

export interface AccessSnapshotCacheOptions {
  ttlMs: number;
  now?: () => number;
}

/**
 * Cache in-memory cho snapshot quyền của người dùng.
 *
 * Lưu Promise thay vì giá trị để nhiều request đồng thời cùng userId chỉ tạo một
 * truy vấn DB (chống cache stampede). Khi loader lỗi, entry được xóa để lần sau
 * thử lại thay vì cache lỗi.
 *
 * Lưu ý: cache cục bộ theo từng instance. Khi chạy nhiều instance, TTL là giới hạn
 * sai lệch tối đa; có thể thay implementation này bằng Redis mà không đổi interface.
 */
export const createAccessSnapshotCache = <T>(
  loader: (userId: number) => Promise<T>,
  options: AccessSnapshotCacheOptions,
): AccessSnapshotCache<T> => {
  const now = options.now ?? Date.now;
  const entries = new Map<number, { expiresAt: number; value: Promise<T> }>();

  return {
    get(userId: number): Promise<T> {
      const existing = entries.get(userId);

      if (existing !== undefined && existing.expiresAt > now()) {
        return existing.value;
      }

      const value = loader(userId);
      entries.set(userId, { expiresAt: now() + options.ttlMs, value });

      void value.catch(() => {
        if (entries.get(userId)?.value === value) {
          entries.delete(userId);
        }
      });

      return value;
    },

    invalidate(userId: number): void {
      entries.delete(userId);
    },

    clear(): void {
      entries.clear();
    },
  };
};