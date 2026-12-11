"use client";

import { AlertCircle } from "lucide-react";
import { useEffect, useRef } from "react";

export function FormErrorBanner({ message }: { message?: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (message) {
      ref.current?.focus();
    }
  }, [message]);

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
