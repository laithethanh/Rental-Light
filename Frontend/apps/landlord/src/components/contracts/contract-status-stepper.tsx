import type { ContractStatus } from "@repo/types";
import { Check, CircleDot } from "lucide-react";
import { cn } from "../../lib/cn";

const STAGES: Array<{ status: ContractStatus; label: string }> = [
  { status: "draft", label: "Soạn thảo" },
  { status: "pending_signature", label: "Chờ ký" },
  { status: "active", label: "Hiệu lực" },
  { status: "finished", label: "Kết thúc" },
  { status: "liquidated", label: "Thanh lý" },
];

const indexOf = (status: ContractStatus): number => {
  if (status === "terminated") return 3;
  const index = STAGES.findIndex((stage) => stage.status === status);
  return index < 0 ? 0 : index;
};

export interface ContractStatusStepperProps {
  status: ContractStatus;
}

export function ContractStatusStepper({ status }: ContractStatusStepperProps) {
  const current = indexOf(status);
  const terminated = status === "terminated";

  return (
    <div className="surface-panel p-4 sm:p-5">
      <ol className="flex items-start gap-0 overflow-x-auto no-scrollbar">
        {STAGES.map((stage, index) => {
          const state =
            index < current ? "done" : index === current ? "current" : "upcoming";
          const label =
            terminated && index === 3 ? "Chấm dứt" : stage.label;
          const isTerminatedNode = terminated && index === 3;

          return (
            <li
              key={stage.status}
              className={cn(
                "relative flex min-w-24 flex-1 flex-col items-center gap-2 last:min-w-20",
                index > 0 && "pl-2",
              )}
            >
              {index > 0 ? (
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-3.5 right-1/2 left-0 h-0.5 -translate-y-1/2",
                    index <= current ? "bg-primary/70" : "bg-border",
                    isTerminatedNode && "bg-destructive/50",
                  )}
                />
              ) : null}

              <span
                className={cn(
                  "relative z-10 grid size-7 place-items-center rounded-full border text-[11px] font-semibold transition-colors",
                  state === "done" &&
                    "border-primary bg-primary text-primary-foreground",
                  state === "current" &&
                    !isTerminatedNode &&
                    "border-primary bg-card text-primary shadow-[0_0_0_4px] shadow-primary/10",
                  state === "upcoming" &&
                    "border-border bg-muted text-muted-foreground",
                  isTerminatedNode &&
                    "border-destructive bg-destructive text-destructive-foreground",
                )}
              >
                {state === "done" ? (
                  <Check className="size-3.5" strokeWidth={2.6} aria-hidden />
                ) : isTerminatedNode ? (
                  <CircleDot className="size-3.5" strokeWidth={2.2} aria-hidden />
                ) : (
                  index + 1
                )}
              </span>

              <span
                className={cn(
                  "text-center text-[11px] leading-tight font-medium sm:text-xs",
                  state === "upcoming" ? "text-muted-foreground" : "text-foreground",
                  isTerminatedNode && "text-destructive",
                )}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
