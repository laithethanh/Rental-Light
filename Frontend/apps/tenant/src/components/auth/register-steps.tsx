"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

function StepBadge({
  index,
  active,
  done,
  label,
}: {
  index: number;
  active: boolean;
  done: boolean;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={cn(
          "grid size-7 place-items-center rounded-full text-xs font-bold transition-all duration-300",
          done || active
            ? "bg-primary text-primary-foreground"
            : "bg-muted text-muted-foreground",
          active && !done && "ring-4 ring-primary/15",
        )}
      >
        {done ? <Check className="size-3.5" strokeWidth={3} /> : index}
      </span>
      <span
        className={cn(
          "text-xs font-semibold transition-colors",
          active ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {label}
      </span>
    </div>
  );
}

export function RegisterSteps({ step }: { step: 1 | 2 }) {
  return (
    <div className="mb-7 flex items-center gap-3">
      <StepBadge index={1} active={step >= 1} done={step > 1} label="Thông tin" />
      <span
        className={cn(
          "h-px flex-1 transition-colors duration-300",
          step > 1 ? "bg-primary/50" : "bg-border",
        )}
      />
      <StepBadge index={2} active={step >= 2} done={false} label="Xác thực" />
    </div>
  );
}
