"use client";

import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "cn";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

type SelectSize = "sm" | "md" | "lg";

export interface SelectProps {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  size?: SelectSize;
  className?: string;
  popupClassName?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

const SIZE_CLASSES: Record<SelectSize, string> = {
  sm: "h-9 px-3",
  md: "h-10 px-3",
  lg: "h-11 px-3",
};

export function Select({
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  options,
  placeholder,
  disabled,
  size = "md",
  className,
  popupClassName,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: SelectProps) {
  return (
    <SelectPrimitive.Root
      name={name}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(next) => {
        if (typeof next === "string") {
          onValueChange?.(next);
        }
      }}
      items={options}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        className={cn(
          "flex w-full items-center justify-between gap-2 rounded-lg border border-border bg-surface-raised text-left text-sm text-foreground outline-none transition-colors",
          "hover:bg-muted focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40",
          "data-disabled:cursor-not-allowed data-disabled:opacity-60",
          "aria-invalid:border-destructive",
          SIZE_CLASSES[size],
          className,
        )}
      >
        <SelectPrimitive.Value
          className="min-w-0 truncate data-placeholder:text-muted-foreground"
          placeholder={placeholder}
        />
        <SelectPrimitive.Icon className="shrink-0 text-muted-foreground">
          <ChevronDown className="size-4" aria-hidden />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner
          alignItemWithTrigger={false}
          sideOffset={6}
          className="z-[75] outline-none select-none"
        >
          <SelectPrimitive.Popup
            className={cn(
              "max-h-[var(--available-height)] min-w-[var(--anchor-width)] origin-[var(--transform-origin)] overflow-y-auto rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-pop",
              "transition-[opacity,transform] duration-150 ease-out data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
              popupClassName,
            )}
          >
            <SelectPrimitive.List>
              {options.map((option) => (
                <SelectPrimitive.Item
                  key={option.value}
                  value={option.value}
                  disabled={option.disabled}
                  className={cn(
                    "grid cursor-default grid-cols-[1rem_1fr] items-center gap-2 rounded-lg py-2 pl-2.5 pr-3 text-sm outline-none select-none",
                    "data-highlighted:bg-muted data-highlighted:text-foreground",
                    "data-disabled:cursor-not-allowed data-disabled:opacity-50",
                  )}
                >
                  <SelectPrimitive.ItemIndicator className="col-start-1">
                    <Check className="size-4 text-primary" aria-hidden />
                  </SelectPrimitive.ItemIndicator>
                  <SelectPrimitive.ItemText className="col-start-2 truncate">
                    {option.label}
                  </SelectPrimitive.ItemText>
                </SelectPrimitive.Item>
              ))}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
