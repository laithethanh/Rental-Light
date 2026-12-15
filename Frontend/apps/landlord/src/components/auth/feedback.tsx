import type { ButtonHTMLAttributes, ReactNode } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { cn } from "../../lib/cn";

export function FormErrorBanner({ message }: { message?: string | null }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      className="animate-auth-rise flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden />
      <span className="leading-relaxed">{message}</span>
    </div>
  );
}

interface SubmitButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  children: ReactNode;
}

export function SubmitButton({
  loading = false,
  children,
  className,
  disabled,
  ...props
}: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={disabled || loading}
      className={cn(
        "group relative inline-flex h-11 w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-primary text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/25 outline-none transition-all duration-200 hover:bg-primary-hover hover:shadow-primary/35 focus-visible:ring-4 focus-visible:ring-primary/30 active:translate-y-px disabled:pointer-events-none disabled:opacity-70",
        className,
      )}
      {...props}
    >
      <span className="auth-shine absolute inset-0" aria-hidden />
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      <span className="relative flex items-center gap-2">{children}</span>
    </button>
  );
}

interface StepIndicatorProps {
  steps: [string, string];
  current: 0 | 1;
}

export function StepIndicator({ steps, current }: StepIndicatorProps) {
  return (
    <ol className="flex items-center gap-2" aria-label="Tiến trình đăng ký">
      {steps.map((label, index) => {
        const done = index < current;
        const active = index === current;

        return (
          <li key={label} className={cn("flex items-center gap-2", index === 0 && "flex-1")}>
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className={cn(
                  "grid size-7 place-items-center rounded-full border text-xs font-bold transition-all duration-300",
                  active
                    ? "border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/30"
                    : done
                      ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                      : "border-border bg-card text-muted-foreground",
                )}
              >
                {done ? "✓" : index + 1}
              </span>
              <span
                className={cn(
                  "text-xs font-semibold transition-colors",
                  active || done ? "text-foreground" : "text-muted-foreground",
                )}
              >
                {label}
              </span>
            </div>
            {index === 0 ? (
              <span
                aria-hidden
                className={cn(
                  "h-px flex-1 rounded-full transition-colors duration-300",
                  done ? "bg-emerald-500/50" : "bg-border",
                )}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
