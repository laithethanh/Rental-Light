"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { AuthOtpChannel } from "@repo/api-client";

export interface PendingRegistration {
  fullName: string;
  phone: string;
  email: string;
  password: string;
  otpChannel: AuthOtpChannel;
  targetMasked: string;
  expiresIn: number;
  resendAfter: number;
  sentAt: number;
  /** Mã OTP backend trả về ở dev khi gửi SMS qua provider console. */
  devCode?: string;
  /** Đường dẫn nội bộ cần quay lại sau khi hoàn tất đăng ký. */
  next?: string;
}

interface RegisterFlowValue {
  pending: PendingRegistration | null;
  /** `true` khi đã nạp xong pending từ sessionStorage (tránh redirect sớm khi F5). */
  hydrated: boolean;
  setPending: (value: PendingRegistration) => void;
  clearPending: () => void;
}

const RegisterFlowContext = createContext<RegisterFlowValue | null>(null);

const STORAGE_KEY = "nhatro:register-flow";

function isPendingRegistration(value: unknown): value is PendingRegistration {
  if (typeof value !== "object" || value === null) return false;

  const candidate = value as Partial<PendingRegistration>;

  return (
    typeof candidate.fullName === "string" &&
    typeof candidate.phone === "string" &&
    typeof candidate.email === "string" &&
    typeof candidate.password === "string" &&
    (candidate.otpChannel === "sms" || candidate.otpChannel === "email") &&
    typeof candidate.targetMasked === "string" &&
    typeof candidate.expiresIn === "number" &&
    typeof candidate.resendAfter === "number" &&
    typeof candidate.sentAt === "number" &&
    (candidate.devCode === undefined || typeof candidate.devCode === "string")
  );
}

function readStoredPending(): PendingRegistration | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;

    const parsed: unknown = JSON.parse(raw);

    return isPendingRegistration(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function writeStoredPending(value: PendingRegistration | null) {
  if (typeof window === "undefined") return;

  try {
    if (value === null) {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    }
  } catch {
    // Bỏ qua khi trình duyệt chặn storage (chế độ riêng tư...).
  }
}

const listeners = new Set<() => void>();
let cachedPending: PendingRegistration | null = null;
let loaded = false;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PendingRegistration | null {
  if (!loaded) {
    cachedPending = readStoredPending();
    loaded = true;
  }

  return cachedPending;
}

function getServerSnapshot(): PendingRegistration | null {
  return null;
}

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function storePending(value: PendingRegistration | null) {
  cachedPending = value;
  loaded = true;
  writeStoredPending(value);
  emit();
}

export function RegisterFlowProvider({ children }: { children: ReactNode }) {
  const pending = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

  const setPending = useCallback((value: PendingRegistration) => {
    storePending(value);
  }, []);

  const clearPending = useCallback(() => {
    storePending(null);
  }, []);

  const value = useMemo<RegisterFlowValue>(
    () => ({ pending, hydrated, setPending, clearPending }),
    [pending, hydrated, setPending, clearPending],
  );

  return <RegisterFlowContext.Provider value={value}>{children}</RegisterFlowContext.Provider>;
}

export function useRegisterFlow(): RegisterFlowValue {
  const context = useContext(RegisterFlowContext);

  if (context === null) {
    throw new Error("useRegisterFlow must be used within RegisterFlowProvider");
  }

  return context;
}
