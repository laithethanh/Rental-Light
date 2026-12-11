"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

interface CopyValueProps {
  label: string;
  value: string;
  copyValue?: string;
}

export function CopyValue({ label, value, copyValue }: CopyValueProps) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyValue ?? value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      return;
    }
  };

  return (
    <div className="flex items-start justify-between gap-3 border-b border-border/60 py-2 last:border-0">
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="flex min-w-0 flex-1 items-center justify-end gap-1.5 text-right text-sm font-medium text-foreground">
        <span className="min-w-0 break-words">{value}</span>
        <button
          type="button"
          onClick={() => {
            void copy();
          }}
          aria-label={`Sao chép ${label.toLowerCase()}`}
          className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {copied ? (
            <Check className="size-3.5 text-status-green-fg" aria-hidden />
          ) : (
            <Copy className="size-3.5" aria-hidden />
          )}
        </button>
      </span>
    </div>
  );
}
