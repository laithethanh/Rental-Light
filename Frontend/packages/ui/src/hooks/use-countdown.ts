import { useCallback, useEffect, useRef, useState } from "react";

export interface UseCountdownOptions {
  /** Mốc epoch (ms) bộ đếm bắt đầu; mặc định là thời điểm effect chạy lần đầu. */
  startedAt?: number;
  /**
   * Tính sẵn số giây còn lại từ `startedAt` ngay lần render đầu. Chỉ nên bật ở
   * ứng dụng client-only (SPA) để tránh nháy giá trị đầy đủ sau khi F5; không
   * bật ở nơi render phía server để tránh lệch hydration do đồng hồ khác nhau.
   */
  seedFromStartedAt?: boolean;
}

export interface UseCountdownResult {
  /** Số giây còn lại, luôn >= 0. */
  secondsLeft: number;
  /** Còn đang đếm (secondsLeft > 0). */
  isActive: boolean;
  /** Đặt lại bộ đếm từ số giây cho trước, tính từ thời điểm gọi. */
  restart: (seconds: number) => void;
}

const toWholeSeconds = (value: number): number =>
  Number.isFinite(value) && value > 0 ? Math.ceil(value) : 0;

/**
 * Đếm ngược dựa trên mốc thời gian tuyệt đối (deadline) thay vì trừ dần mỗi tick.
 * Nhờ vậy khi tab bị trình duyệt throttle/ẩn, giá trị vẫn được tính lại theo đồng hồ
 * thực mỗi khi timer chạy hoặc khi tab được focus/visible trở lại — bộ đếm không bị dừng.
 *
 * `initialSeconds`/`startedAt` chỉ dùng để khởi tạo; để đặt lại sau này hãy gọi `restart`.
 */
export function useCountdown(
  initialSeconds: number,
  { startedAt, seedFromStartedAt = false }: UseCountdownOptions = {},
): UseCountdownResult {
  const [secondsLeft, setSecondsLeft] = useState(() => {
    if (!seedFromStartedAt || startedAt === undefined) {
      return toWholeSeconds(initialSeconds);
    }

    const elapsedSeconds = Math.max(0, (Date.now() - startedAt) / 1000);

    return toWholeSeconds(initialSeconds - elapsedSeconds);
  });
  const deadlineRef = useRef<number | null>(null);

  const sync = useCallback(() => {
    if (deadlineRef.current === null) {
      deadlineRef.current = (startedAt ?? Date.now()) + toWholeSeconds(initialSeconds) * 1000;
    }

    const next = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
    setSecondsLeft((previous) => (previous === next ? previous : next));
  }, [initialSeconds, startedAt]);

  useEffect(() => {
    // Seed lại deadline mỗi khi đầu vào đổi (ví dụ gửi lại OTP làm đổi sentAt),
    // để bộ đếm vẫn đúng kể cả khi component được giữ lại giữa các lần điều hướng.
    deadlineRef.current = (startedAt ?? Date.now()) + toWholeSeconds(initialSeconds) * 1000;
    sync();

    const interval = window.setInterval(sync, 500);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        sync();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", sync);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", sync);
    };
  }, [sync, initialSeconds, startedAt]);

  const restart = useCallback((seconds: number) => {
    const normalized = toWholeSeconds(seconds);
    deadlineRef.current = Date.now() + normalized * 1000;
    setSecondsLeft(normalized);
  }, []);

  return { secondsLeft, isActive: secondsLeft > 0, restart };
}
