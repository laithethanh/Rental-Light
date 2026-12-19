import {
  forwardRef,
  useId,
  useState,
  type ButtonHTMLAttributes,
  type FocusEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../lib/cn";

const CONTROL_BASE =
  "h-11 w-full rounded-xl border bg-background/70 text-sm text-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.55)] outline-none transition-all duration-200 placeholder:text-muted-foreground/60 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70 dark:shadow-none";

const CONTROL_NORMAL =
  "border-input hover:border-primary/50 focus:border-primary focus-visible:ring-4 focus-visible:ring-primary/15";

const CONTROL_ERROR =
  "border-destructive/60 focus:border-destructive focus-visible:ring-4 focus-visible:ring-destructive/15";

interface AuthFieldChromeProps {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}

function AuthFieldChrome({
  id,
  label,
  error,
  hint,
  action,
  children,
}: AuthFieldChromeProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label
          htmlFor={id}
          className="text-[13px] font-semibold text-foreground"
        >
          {label}
        </label>
        {action}
      </div>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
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
          id={`${id}-hint`}
          className="text-xs leading-relaxed text-muted-foreground"
        >
          {hint}
        </div>
      ) : null}
    </div>
  );
}

export interface AuthTextFieldProps
  extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
  rightSlot?: ReactNode;
}

export const AuthTextField = forwardRef<HTMLInputElement, AuthTextFieldProps>(
  function AuthTextField(
    {
      id,
      label,
      error,
      hint,
      action,
      icon: Icon,
      rightSlot,
      className,
      ...props
    },
    ref,
  ) {
    const autoId = useId();
    const fieldId = id ?? autoId;
    const hasRight = rightSlot !== undefined && rightSlot !== null;

    return (
      <AuthFieldChrome
        id={fieldId}
        label={label}
        error={error}
        hint={hint}
        action={action}
      >
        <div className="group relative">
          {Icon ? (
            <Icon
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary"
              strokeWidth={1.9}
              aria-hidden
            />
          ) : null}
          <input
            ref={ref}
            id={fieldId}
            aria-invalid={error ? true : undefined}
            aria-describedby={
              error
                ? `${fieldId}-error`
                : hint !== undefined && hint !== null
                  ? `${fieldId}-hint`
                  : undefined
            }
            className={cn(
              CONTROL_BASE,
              "px-3.5",
              Icon && "pl-10",
              hasRight && "pr-11",
              error ? CONTROL_ERROR : CONTROL_NORMAL,
              className,
            )}
            {...props}
          />
          {hasRight ? (
            <span className="absolute top-1/2 right-2 inline-flex -translate-y-1/2 items-center">
              {rightSlot}
            </span>
          ) : null}
        </div>
      </AuthFieldChrome>
    );
  },
);

export interface AuthPasswordFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
}

export const AuthPasswordField = forwardRef<
  HTMLInputElement,
  AuthPasswordFieldProps
>(function AuthPasswordField(
  {
    id,
    label,
    error,
    hint,
    action,
    icon: Icon,
    className,
    onKeyDown,
    onKeyUp,
    onBlur,
    ...props
  },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);

  const updateCapsLock = (event: KeyboardEvent<HTMLInputElement>) => {
    if (typeof event.getModifierState === "function") {
      setCapsLock(event.getModifierState("CapsLock"));
    }
  };

  return (
    <AuthFieldChrome
      id={fieldId}
      label={label}
      error={error}
      hint={
        capsLock && !error ? (
          <span className="font-medium text-amber-600 dark:text-amber-400">
            Caps Lock đang bật.
          </span>
        ) : (
          hint
        )
      }
      action={action}
    >
      <div className="group relative">
        {Icon ? (
          <Icon
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-primary"
            strokeWidth={1.9}
            aria-hidden
          />
        ) : null}
        <input
          ref={ref}
          id={fieldId}
          type={visible ? "text" : "password"}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            error
              ? `${fieldId}-error`
              : hint !== undefined && hint !== null
                ? `${fieldId}-hint`
                : undefined
          }
          onKeyDown={(event) => {
            updateCapsLock(event);
            onKeyDown?.(event);
          }}
          onKeyUp={(event) => {
            updateCapsLock(event);
            onKeyUp?.(event);
          }}
          onBlur={(event: FocusEvent<HTMLInputElement>) => {
            setCapsLock(false);
            onBlur?.(event);
          }}
          className={cn(
            CONTROL_BASE,
            "px-3.5",
            Icon && "pl-10",
            "pr-11",
            error ? CONTROL_ERROR : CONTROL_NORMAL,
            className,
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          aria-pressed={visible}
          className="absolute top-1/2 right-1.5 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {visible ? (
            <EyeOff className="size-4" strokeWidth={1.9} aria-hidden />
          ) : (
            <Eye className="size-4" strokeWidth={1.9} aria-hidden />
          )}
        </button>
      </div>
    </AuthFieldChrome>
  );
});

export function AuthErrorBanner({ message }: { message?: string | null }) {
  if (!message) return null;

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="animate-auth-rise flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-destructive/10 px-3.5 py-3 text-sm font-medium text-destructive"
    >
      <AlertCircle
        className="mt-0.5 size-4 shrink-0"
        strokeWidth={2}
        aria-hidden
      />
      <span className="leading-relaxed">{message}</span>
    </div>
  );
}

export interface AuthSubmitButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  children: ReactNode;
}

export function AuthSubmitButton({
  loading = false,
  children,
  className,
  disabled,
  ...props
}: AuthSubmitButtonProps) {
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
