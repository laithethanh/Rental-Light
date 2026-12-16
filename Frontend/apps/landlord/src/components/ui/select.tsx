import { AlertCircle } from "lucide-react";
import {
  Children,
  Fragment,
  isValidElement,
  useId,
  type ReactNode,
} from "react";
import { cn } from "../../lib/cn";
import { SelectMenu, type SelectMenuOption } from "./select-menu";

export interface SelectChangeEvent {
  target: { value: string; name?: string };
  currentTarget: { value: string; name?: string };
}

export interface SelectProps {
  id?: string;
  name?: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  action?: ReactNode;
  optional?: boolean;
  required?: boolean;
  className?: string;
  value?: string | number | readonly string[];
  onChange?: (event: SelectChangeEvent) => void;
  onBlur?: () => void;
  disabled?: boolean;
  placeholder?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  children?: ReactNode;
}

function collectOptions(children: ReactNode): SelectMenuOption[] {
  const options: SelectMenuOption[] = [];

  const visit = (node: ReactNode) => {
    Children.forEach(node, (child) => {
      if (Array.isArray(child)) {
        visit(child);
        return;
      }
      if (!isValidElement(child)) return;
      if (child.type === Fragment) {
        visit((child.props as { children?: ReactNode }).children);
        return;
      }
      if (child.type === "option") {
        const props = child.props as {
          value?: string | number;
          disabled?: boolean;
          children?: ReactNode;
        };
        options.push({
          value: props.value === undefined ? "" : String(props.value),
          label: props.children ?? "",
          disabled: Boolean(props.disabled),
        });
        return;
      }
      const nested = (child.props as { children?: ReactNode }).children;
      if (nested !== undefined) visit(nested);
    });
  };

  visit(children);
  return options;
}

function normalizeValue(
  value: SelectProps["value"],
): string {
  if (Array.isArray(value)) return String(value[0] ?? "");
  if (value === undefined || value === null) return "";
  return String(value);
}

export function Select({
  id,
  name,
  label,
  hint,
  error,
  action,
  optional,
  required,
  className,
  value,
  onChange,
  onBlur,
  disabled,
  placeholder,
  "aria-label": ariaLabel,
  children,
}: SelectProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const options = collectOptions(children);
  const currentValue = normalizeValue(value);
  const describedBy =
    error !== undefined
      ? `${fieldId}-error`
      : hint !== undefined && hint !== null
        ? `${fieldId}-hint`
        : undefined;
  const fallbackLabel =
    typeof label === "string" || typeof label === "number"
      ? String(label)
      : "Chọn giá trị";

  const control = (
    <SelectMenu
      id={fieldId}
      name={name}
      value={currentValue}
      onChange={(nextValue) => {
        onChange?.({
          target: { value: nextValue, name },
          currentTarget: { value: nextValue, name },
        });
      }}
      onBlur={onBlur}
      options={options}
      ariaLabel={ariaLabel ?? fallbackLabel}
      aria-describedby={describedBy}
      aria-invalid={error !== undefined ? true : undefined}
      aria-required={required || undefined}
      disabled={disabled}
      placeholder={placeholder}
      className={cn(
        "h-10 w-full",
        error !== undefined &&
          "border-destructive/70 hover:border-destructive/70 focus-visible:border-destructive focus-visible:ring-destructive/30",
        className,
      )}
    />
  );

  if (label === undefined) return control;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={fieldId} className="text-sm font-medium text-foreground">
          {label}
          {required ? (
            <span className="ml-0.5 text-destructive" aria-hidden>
              *
            </span>
          ) : null}
          {optional ? (
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
              (không bắt buộc)
            </span>
          ) : null}
        </label>
        {action}
      </div>
      {control}
      {error !== undefined ? (
        <p
          id={`${fieldId}-error`}
          role="alert"
          className="flex items-start gap-1.5 text-xs font-medium text-destructive"
        >
          <AlertCircle
            className="mt-px size-3.5 shrink-0"
            strokeWidth={2}
            aria-hidden
          />
          <span>{error}</span>
        </p>
      ) : hint !== undefined && hint !== null ? (
        <div
          id={`${fieldId}-hint`}
          className="text-xs leading-relaxed text-muted-foreground"
        >
          {hint}
        </div>
      ) : null}
    </div>
  );
}
