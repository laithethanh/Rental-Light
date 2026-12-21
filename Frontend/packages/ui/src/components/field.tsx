import {
  createContext,
  forwardRef,
  useContext,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "../lib/cn";

interface FieldContextValue {
  id: string;
  error?: string;
  hint?: ReactNode;
  required: boolean;
  describedBy?: string;
  invalid: boolean;
}

const FieldContext = createContext<FieldContextValue | null>(null);

const CONTROL_BASE =
  "w-full rounded-lg border bg-card text-sm text-foreground shadow-sm outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70";

const CONTROL_NORMAL = "border-input hover:border-primary/50 focus:border-primary";
const CONTROL_ERROR =
  "border-destructive/70 focus:border-destructive focus-visible:ring-destructive/30";

const describedByOf = (
  id: string,
  error: string | undefined,
  hint: ReactNode,
): string | undefined => {
  if (error) return `${id}-error`;
  if (hint !== undefined && hint !== null) return `${id}-hint`;
  return undefined;
};

function FieldChrome({
  id,
  label,
  error,
  hint,
  required,
  optional,
  action,
  children,
}: {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  required: boolean;
  optional?: boolean;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-sm font-medium text-foreground">
          {label}
          {required ? (
            <span className="ml-0.5 text-destructive" aria-hidden>
              *
            </span>
          ) : null}
          {optional ? (
            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
              {" (không bắt buộc)"}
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
          className="flex items-start gap-1.5 text-xs font-medium text-destructive"
        >
          <AlertCircle className="mt-px size-3.5 shrink-0" strokeWidth={2} aria-hidden />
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

export interface FieldProps {
  id?: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  optional?: boolean;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Field({
  id,
  label,
  hint,
  error,
  required = false,
  optional,
  action,
  className,
  children,
}: FieldProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <FieldContext.Provider
      value={{
        id: fieldId,
        error,
        hint,
        required,
        invalid: Boolean(error),
        describedBy: describedByOf(fieldId, error, hint),
      }}
    >
      <div className={className}>
        <FieldChrome
          id={fieldId}
          label={label}
          error={error}
          hint={hint}
          required={required}
          optional={optional}
          action={action}
        >
          {children}
        </FieldChrome>
      </div>
    </FieldContext.Provider>
  );
}

interface FieldAwareProps {
  hint?: ReactNode;
  error?: string;
  action?: ReactNode;
  optional?: boolean;
}

interface ResolvedField {
  id: string;
  error?: string;
  hint?: ReactNode;
  required: boolean;
  describedBy?: string;
  invalid: boolean;
  wrap: (label: ReactNode, control: ReactNode) => ReactNode;
}

function useResolvedField(
  idProp: string | undefined,
  errorProp: string | undefined,
  hintProp: ReactNode,
  requiredProp: boolean | undefined,
  optional: boolean | undefined,
  action: ReactNode | undefined,
): ResolvedField {
  const context = useContext(FieldContext);
  const autoId = useId();
  const id = idProp ?? context?.id ?? autoId;
  const error = errorProp ?? context?.error;
  const hint = hintProp ?? context?.hint;
  const required = requiredProp ?? context?.required ?? false;
  const describedBy =
    error || hint !== undefined && hint !== null
      ? describedByOf(id, error, hint)
      : context?.describedBy;

  const wrap = (labelNode: ReactNode, control: ReactNode) => {
    if (labelNode === undefined) return control;

    return (
      <FieldChrome
        id={id}
        label={labelNode}
        error={error}
        hint={hint}
        required={required}
        optional={optional}
        action={action}
      >
        {control}
      </FieldChrome>
    );
  };

  return {
    id,
    error,
    hint,
    required,
    describedBy,
    invalid: Boolean(error),
    wrap,
  };
}

export interface TextFieldProps
  extends InputHTMLAttributes<HTMLInputElement>,
    FieldAwareProps {
  label?: ReactNode;
  leftIcon?: ReactNode;
  rightSlot?: ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  function TextField(
    {
      id,
      label,
      hint,
      error,
      action,
      optional,
      required,
      leftIcon,
      rightSlot,
      className,
      ...props
    },
    ref,
  ) {
    const field = useResolvedField(id, error, hint, required, optional, action);
    const hasLeft = leftIcon !== undefined && leftIcon !== null;
    const hasRight = rightSlot !== undefined && rightSlot !== null;

    const control = (
      <div className="relative">
        {hasLeft ? (
          <span
            className="pointer-events-none absolute top-1/2 left-3 inline-flex -translate-y-1/2 items-center text-muted-foreground [&_svg]:size-4"
            aria-hidden
          >
            {leftIcon}
          </span>
        ) : null}
        <input
          ref={ref}
          id={field.id}
          required={field.required}
          aria-invalid={field.invalid || undefined}
          aria-describedby={field.describedBy}
          className={cn(
            CONTROL_BASE,
            "h-10 px-3",
            hasLeft && "pl-9",
            hasRight && "pr-10",
            field.error ? CONTROL_ERROR : CONTROL_NORMAL,
            className,
          )}
          {...props}
        />
        {hasRight ? (
          <span className="absolute top-1/2 right-1.5 inline-flex -translate-y-1/2 items-center">
            {rightSlot}
          </span>
        ) : null}
      </div>
    );

    return <>{field.wrap(label, control)}</>;
  },
);

export interface TextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement>,
    FieldAwareProps {
  label?: ReactNode;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  function Textarea(
    { id, label, hint, error, action, optional, required, className, ...props },
    ref,
  ) {
    const field = useResolvedField(id, error, hint, required, optional, action);

    const control = (
      <textarea
        ref={ref}
        id={field.id}
        required={field.required}
        aria-invalid={field.invalid || undefined}
        aria-describedby={field.describedBy}
        className={cn(
          CONTROL_BASE,
          "min-h-24 resize-y px-3 py-2.5 leading-relaxed",
          field.error ? CONTROL_ERROR : CONTROL_NORMAL,
          className,
        )}
        {...props}
      />
    );

    return <>{field.wrap(label, control)}</>;
  },
);

export interface SelectProps
  extends SelectHTMLAttributes<HTMLSelectElement>,
    FieldAwareProps {
  label?: ReactNode;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    { id, label, hint, error, action, optional, required, className, children, ...props },
    ref,
  ) {
    const field = useResolvedField(id, error, hint, required, optional, action);

    const control = (
      <select
        ref={ref}
        id={field.id}
        required={field.required}
        aria-invalid={field.invalid || undefined}
        aria-describedby={field.describedBy}
        className={cn(
          CONTROL_BASE,
          "h-10 appearance-none bg-[length:16px_16px] bg-[right_0.65rem_center] bg-no-repeat px-3 pr-9",
          field.error ? CONTROL_ERROR : CONTROL_NORMAL,
          className,
        )}
        style={{
          backgroundImage:
            "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2364748b' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E\")",
        }}
        {...props}
      >
        {children}
      </select>
    );

    return <>{field.wrap(label, control)}</>;
  },
);


