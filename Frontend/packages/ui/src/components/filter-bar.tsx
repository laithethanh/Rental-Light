import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Button } from "./button";

export interface FilterBarProps {
  children: ReactNode;
  onReset?: () => void;
  resetLabel?: string;
  sticky?: boolean;
  className?: string;
}

export function FilterBar({
  children,
  onReset,
  resetLabel = "Đặt lại",
  sticky = false,
  className,
}: FilterBarProps) {
  return (
    <div
      className={cn(
        "mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3 shadow-card",
        sticky && "sticky top-16 z-10 bg-card/95 backdrop-blur",
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
        {children}
      </div>
      {onReset !== undefined ? (
        <Button
          variant="ghost"
          size="sm"
          onClick={onReset}
          leftIcon={<RotateCcw aria-hidden />}
          className="shrink-0 text-muted-foreground"
        >
          {resetLabel}
        </Button>
      ) : null}
    </div>
  );
}
