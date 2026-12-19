import { Check, Copy } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";

export const REDACTED_VALUE = "••••";

export const SENSITIVE_KEY_PATTERN =
  /password|token|secret|otp|codeHash|cccd|identityNumber|bankAccountNumber/i;

export function redactSensitiveData(
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }

  if (seen.has(value)) {
    return "[Circular]";
  }

  seen.add(value);

  try {
    if (Array.isArray(value)) {
      return value.map((item) => redactSensitiveData(item, seen));
    }

    const result: Record<string, unknown> = {};

    for (const [key, entry] of Object.entries(value)) {
      result[key] = SENSITIVE_KEY_PATTERN.test(key)
        ? REDACTED_VALUE
        : redactSensitiveData(entry, seen);
    }

    return result;
  } finally {
    seen.delete(value);
  }
}

const serializeJson = (value: unknown): string | null => {
  if (value === null || value === undefined) {
    return null;
  }

  try {
    return JSON.stringify(redactSensitiveData(value), null, 2) ?? "null";
  } catch {
    return String(value);
  }
};

export interface JsonViewerProps {
  value: unknown;
  label: ReactNode;
  copyLabel?: string;
  emptyText?: string;
  className?: string;
}

export function JsonViewer({
  value,
  label,
  copyLabel = "JSON",
  emptyText = "Không có dữ liệu",
  className,
}: JsonViewerProps) {
  const serialized = useMemo(() => serializeJson(value), [value]);
  const [copied, setCopied] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    setCopied(false);
  }, [serialized]);

  useEffect(
    () => () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    },
    [],
  );

  const copy = async () => {
    if (serialized === null) return;

    try {
      await navigator.clipboard.writeText(serialized);
      setCopied(true);

      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }

      timeoutRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className={cn(
        "min-w-0 overflow-hidden rounded-lg border border-border bg-card",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/50 px-3 py-2">
        <span className="min-w-0 truncate font-mono text-xs font-semibold text-foreground">
          {label}
        </span>
        <div className="flex shrink-0 items-center gap-1.5">
          <span
            role="status"
            aria-live="polite"
            className="min-w-[76px] text-right text-[11px] font-medium text-status-green-fg"
          >
            {copied ? "Đã sao chép" : ""}
          </span>
          <button
            type="button"
            disabled={serialized === null}
            onClick={() => {
              void copy();
            }}
            aria-label={`Sao chép ${copyLabel} dạng JSON`}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40"
          >
            {copied ? (
              <Check
                className="size-3.5 text-status-green-fg"
                strokeWidth={2}
                aria-hidden
              />
            ) : (
              <Copy className="size-3.5" strokeWidth={1.9} aria-hidden />
            )}
            Sao chép
          </button>
        </div>
      </div>

      {serialized === null ? (
        <p className="px-3 py-5 text-xs text-muted-foreground italic">
          {emptyText}
        </p>
      ) : (
        <pre
          tabIndex={0}
          aria-label={`Nội dung ${copyLabel}`}
          className="max-h-80 overflow-auto px-3 py-2.5 font-mono text-xs leading-5 whitespace-pre text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none"
        >
          {serialized}
        </pre>
      )}
    </div>
  );
}
