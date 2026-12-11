"use client";

import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

const inputBase =
  "peer h-11 w-full rounded-xl border bg-card text-sm font-medium text-foreground shadow-sm outline-none transition-all duration-200 placeholder:font-normal placeholder:text-muted-foreground/70 disabled:cursor-not-allowed disabled:opacity-60";

const stateNormal =
  "border-input/50 hover:border-input focus:border-primary focus:ring-4 focus:ring-primary/15";

const stateError =
  "border-destructive/60 focus:border-destructive focus:ring-4 focus:ring-destructive/15";

const describedBy = (id: string, error?: string, hint?: ReactNode): string | undefined => {
  const ids: string[] = [];

  if (error) ids.push(`${id}-error`);
  else if (hint) ids.push(`${id}-hint`);

  return ids.length > 0 ? ids.join(" ") : undefined;
};

interface FieldChromeProps {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
}

function FieldChrome({ id, label, error, hint, children, action }: FieldChromeProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-semibold text-foreground">
          {label}
          <span aria-hidden className="ml-0.5 text-destructive">*</span>
        </label>
        {action}
      </div>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="flex items-center gap-1 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      ) : hint ? (
        <div id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </div>
      ) : null}
    </div>
  );
}

export interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  icon?: LucideIcon;
  error?: string;
  hint?: ReactNode;
  action?: ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  function TextField({ id, label, icon: Icon, error, hint, action, className, ...props }, ref) {
    return (
      <FieldChrome id={id ?? ""} label={label} error={error} hint={hint} action={action}>
        <div className="group relative">
          {Icon && (
            <Icon
              className={cn(
                "pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground/70 transition-colors duration-200 group-focus-within:text-primary",
                error && "text-destructive/70 group-focus-within:text-destructive",
              )}
              strokeWidth={1.9}
              aria-hidden
            />
          )}
          <input
            ref={ref}
            id={id}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(id ?? "", error, hint)}
            className={cn(
              inputBase,
              error ? stateError : stateNormal,
              Icon ? "pl-10" : "pl-3.5",
              "pr-3.5",
              className,
            )}
            {...props}
          />
        </div>
      </FieldChrome>
    );
  },
);

export interface PasswordFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
}

export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField(
    { id, label, icon: Icon, error, hint, action, className, ...props },
    ref,
  ) {
    const [visible, setVisible] = useState(false);

    return (
      <FieldChrome id={id ?? ""} label={label} error={error} hint={hint} action={action}>
        <div className="group relative">
          {Icon && (
            <Icon
              className={cn(
                "pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground/70 transition-colors duration-200 group-focus-within:text-primary",
                error && "text-destructive/70 group-focus-within:text-destructive",
              )}
              strokeWidth={1.9}
              aria-hidden
            />
          )}
          <input
            ref={ref}
            id={id}
            type={visible ? "text" : "password"}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(id ?? "", error, hint)}
            className={cn(
              inputBase,
              error ? stateError : stateNormal,
              Icon ? "pl-10" : "pl-3.5",
              "pr-11",
              className,
            )}
            {...props}
          />
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            className="absolute right-2 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {visible ? (
              <EyeOff className="size-[18px]" strokeWidth={1.9} />
            ) : (
              <Eye className="size-[18px]" strokeWidth={1.9} />
            )}
          </button>
        </div>
      </FieldChrome>
    );
  },
);
