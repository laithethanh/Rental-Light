import { useId, type ReactNode } from "react";
import { cn } from "../lib/cn";

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  id?: string;
  name?: string;
  label?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
  onBlur?: () => void;
}

export function Switch({
  checked,
  onCheckedChange,
  id,
  name,
  label,
  description,
  disabled = false,
  className,
  onBlur,
}: SwitchProps) {
  const autoId = useId();
  const switchId = id ?? autoId;
  const labelId = `${switchId}-label`;
  const descriptionId = `${switchId}-description`;
  const hasLabel = label !== undefined && label !== null;
  const hasDescription = description !== undefined && description !== null;

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3",
        className,
      )}
    >
      {hasLabel ? (
        <div className="min-w-0">
          <label
            id={labelId}
            htmlFor={switchId}
            className={cn(
              "text-sm font-medium text-foreground",
              disabled && "cursor-not-allowed opacity-70",
            )}
          >
            {label}
          </label>
          {hasDescription ? (
            <p
              id={descriptionId}
              className="mt-0.5 text-xs leading-relaxed text-muted-foreground"
            >
              {description}
            </p>
          ) : null}
        </div>
      ) : null}

      <button
        id={switchId}
        type="button"
        role="switch"
        name={name}
        aria-checked={checked}
        aria-labelledby={hasLabel ? labelId : undefined}
        aria-describedby={hasDescription ? descriptionId : undefined}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        onBlur={onBlur}
        className={cn(
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border border-transparent p-0 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-60",
          checked ? "bg-primary" : "bg-muted-foreground/35",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "pointer-events-none inline-block size-5 rounded-full bg-primary-foreground shadow-sm transition-transform",
            checked ? "translate-x-[22px]" : "translate-x-0.5",
          )}
        />
      </button>
    </div>
  );
}
