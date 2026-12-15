import {
  forwardRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { cn } from "../../lib/cn";

const inputBase =
  "peer h-11 w-full rounded-xl border bg-card text-sm font-medium text-foreground shadow-sm outline-none transition-all duration-200 placeholder:font-normal placeholder:text-muted-foreground/60 disabled:cursor-not-allowed disabled:opacity-60";

const stateNormal =
  "border-input/60 hover:border-input focus:border-primary focus:ring-4 focus:ring-primary/15";

const stateError =
  "border-destructive/60 focus:border-destructive focus:ring-4 focus:ring-destructive/15";

const describedBy = (
  id: string,
  error?: string,
  hint?: ReactNode,
): string | undefined => {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
};

interface FieldChromeProps {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  action?: ReactNode;
  optional?: boolean;
  children: ReactNode;
}

function FieldChrome({
  id,
  label,
  error,
  hint,
  action,
  optional,
  children,
}: FieldChromeProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-semibold text-foreground">
          {label}
          {optional ? (
            <span className="ml-1 text-xs font-normal text-muted-foreground">
              (không bắt buộc)
            </span>
          ) : null}
        </label>
        {action}
      </div>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="animate-auth-fade text-xs font-medium text-destructive"
        >
          {error}
        </p>
      ) : hint ? (
        <div id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">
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
  optional?: boolean;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  function TextField(
    { id, label, icon: Icon, error, hint, action, optional, className, ...props },
    ref,
  ) {
    const fieldId = id ?? "";
    return (
      <FieldChrome
        id={fieldId}
        label={label}
        error={error}
        hint={hint}
        action={action}
        optional={optional}
      >
        <div className="group relative">
          {Icon ? (
            <Icon
              className={cn(
                "pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground/70 transition-colors duration-200 group-focus-within:text-primary",
                error && "text-destructive/70 group-focus-within:text-destructive",
              )}
              strokeWidth={1.9}
              aria-hidden
            />
          ) : null}
          <input
            ref={ref}
            id={fieldId}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(fieldId, error, hint)}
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
  icon?: LucideIcon;
  error?: string;
  hint?: ReactNode;
  action?: ReactNode;
}

export const PasswordField = forwardRef<HTMLInputElement, PasswordFieldProps>(
  function PasswordField(
    { id, label, icon: Icon, error, hint, action, className, ...props },
    ref,
  ) {
    const [visible, setVisible] = useState(false);
    const fieldId = id ?? "";

    return (
      <FieldChrome id={fieldId} label={label} error={error} hint={hint} action={action}>
        <div className="group relative">
          {Icon ? (
            <Icon
              className={cn(
                "pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground/70 transition-colors duration-200 group-focus-within:text-primary",
                error && "text-destructive/70 group-focus-within:text-destructive",
              )}
              strokeWidth={1.9}
              aria-hidden
            />
          ) : null}
          <input
            ref={ref}
            id={fieldId}
            type={visible ? "text" : "password"}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(fieldId, error, hint)}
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
            aria-pressed={visible}
            tabIndex={-1}
            className="absolute top-1/2 right-2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground/70 transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
