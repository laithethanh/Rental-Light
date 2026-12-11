"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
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
  /** Đường dẫn nội bộ cần quay lại sau khi hoàn tất đăng ký. */
  next?: string;
}

interface RegisterFlowValue {
  pending: PendingRegistration | null;
  setPending: (value: PendingRegistration) => void;
  clearPending: () => void;
}

const RegisterFlowContext = createContext<RegisterFlowValue | null>(null);

export function RegisterFlowProvider({ children }: { children: ReactNode }) {
  const [pending, setPendingState] = useState<PendingRegistration | null>(null);

  const setPending = useCallback((value: PendingRegistration) => {
    setPendingState(value);
  }, []);

  const clearPending = useCallback(() => {
    setPendingState(null);
  }, []);

  const value = useMemo<RegisterFlowValue>(
    () => ({ pending, setPending, clearPending }),
    [pending, setPending, clearPending],
  );

  return <RegisterFlowContext.Provider value={value}>{children}</RegisterFlowContext.Provider>;
}

export function useRegisterFlow(): RegisterFlowValue {
  const context = useContext(RegisterFlowContext);

  if (context === null) {
    throw new Error("useRegisterFlow must be used within a RegisterFlowProvider");
  }

  return context;
}
