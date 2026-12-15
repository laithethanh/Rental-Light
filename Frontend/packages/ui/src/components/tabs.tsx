import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../lib/cn";

export interface TabItem {
  value: string;
  label: ReactNode;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  items: readonly TabItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  variant?: "underline" | "pill";
  className?: string;
  ariaLabel?: string;
}

export function Tabs({
  items,
  value,
  defaultValue,
  onValueChange,
  variant = "underline",
  className,
  ariaLabel = "Tab",
}: TabsProps) {
  const [internal, setInternal] = useState(
    () => defaultValue ?? items[0]?.value ?? "",
  );
  const activeValue = value ?? internal;
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (next: string) => {
    if (value === undefined) setInternal(next);
    onValueChange?.(next);
  };

  const enabledItems = items.filter((item) => !item.disabled);

  const handleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentValue: string,
  ) => {
    const currentIndex = enabledItems.findIndex(
      (item) => item.value === currentValue,
    );
    if (currentIndex < 0) return;

    let nextIndex: number | null = null;

    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % enabledItems.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + enabledItems.length) % enabledItems.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = enabledItems.length - 1;
    }

    if (nextIndex === null) return;
    const nextItem = enabledItems[nextIndex];
    if (nextItem === undefined) return;

    event.preventDefault();
    select(nextItem.value);
    const target = items.findIndex((item) => item.value === nextItem.value);
    if (target >= 0) buttonsRef.current[target]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        "flex min-w-0 items-center gap-1 overflow-x-auto no-scrollbar",
        variant === "underline"
          ? "border-b border-border"
          : "w-fit rounded-xl bg-muted p-1",
        className,
      )}
    >
      {items.map((item, index) => {
        const active = item.value === activeValue;
        return (
          <button
            key={item.value}
            ref={(node) => {
              buttonsRef.current[index] = node;
            }}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={item.disabled}
            tabIndex={active ? 0 : -1}
            onClick={() => {
              if (!item.disabled) select(item.value);
            }}
            onKeyDown={(event) => handleKeyDown(event, item.value)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
              variant === "underline"
                ? cn(
                    "-mb-px border-b-2 px-3 py-2.5",
                    active
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )
                : cn(
                    "rounded-lg px-3 py-1.5",
                    active
                      ? "bg-card text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground",
                  ),
            )}
          >
            {item.icon !== undefined ? (
              <span className="inline-flex items-center [&_svg]:size-4" aria-hidden>
                {item.icon}
              </span>
            ) : null}
            {item.label}
            {item.count !== undefined ? (
              <span
                className={cn(
                  "ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] leading-none font-semibold tabular-nums",
                  active
                    ? "bg-primary/10 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                {item.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
