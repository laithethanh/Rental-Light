"use client";

import { AlertCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export function FormErrorBanner({
  message,
  focusKey,
}: {
  message?: string;
  focusKey?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (message) {
      ref.current?.focus();
    }
  }, [message, focusKey]);

  if (!message) return null;

  return (
    <div
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="flex items-start gap-2.5 rounded-xl border border-destructive/30 bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive outline-none focus-visible:ring-2 focus-visible:ring-destructive/40"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden />
      <span>{message}</span>
    </div>
  );
}

/**
 * Quản lý lỗi cấp form cho các form auth: giữ message + một khoá đổi mỗi lần
 * đặt lỗi để `FormErrorBanner` có thể focus lại kể cả khi lỗi lặp y hệt.
 */
export function useFormError() {
  const [message, setMessage] = useState<string | undefined>(undefined);
  const [focusKey, setFocusKey] = useState(0);

  const set = useCallback((next: string | undefined) => {
    setMessage(next);
    setFocusKey((value) => value + 1);
  }, []);

  return { formError: message, formErrorKey: focusKey, setFormError: set };
}
