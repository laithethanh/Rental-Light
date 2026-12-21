import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CalendarDays } from "lucide-react";
import { TextField } from "./field";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const pad2 = (value: number) => String(value).padStart(2, "0");

const isIsoDate = (value: string): boolean => {
  if (!ISO_DATE_RE.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
};

const isoToDisplay = (value: string): string => {
  if (!isIsoDate(value)) return "";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
};

const formatDigits = (digits: string): string => {
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4, 8)}`;
};

const digitsToIso = (digits: string): string | null => {
  if (digits.length !== 8) return null;
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const iso = `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
  return isIsoDate(iso) ? iso : null;
};

const displayToIso = (text: string): string | null => {
  const digits = text.replace(/\D/g, "");
  return digitsToIso(digits);
};

export interface DateFieldProps {
  value: string;
  onChange: (value: string) => void;
  id?: string;
  name?: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  optional?: boolean;
  required?: boolean;
  disabled?: boolean;
  min?: string;
  max?: string;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
  onBlur?: () => void;
}

export function DateField({
  value,
  onChange,
  id,
  name,
  label,
  hint,
  error,
  optional,
  required = false,
  disabled = false,
  min,
  max,
  placeholder = "dd/mm/yyyy",
  className,
  ariaLabel,
  onBlur,
}: DateFieldProps) {
  const [text, setText] = useState(() => isoToDisplay(value));
  const [internalError, setInternalError] = useState<string | undefined>();
  const pendingEmitRef = useRef<string | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (pendingEmitRef.current !== null) {
      if (pendingEmitRef.current === value) {
        pendingEmitRef.current = null;
        return;
      }
      pendingEmitRef.current = null;
    }
    setText(isoToDisplay(value));
    setInternalError(undefined);
  }, [value]);

  const emit = (next: string) => {
    pendingEmitRef.current = next;
    onChange(next);
  };

  const handleTextChange = (raw: string) => {
    const digits = raw.replace(/\D/g, "").slice(0, 8);
    const nextText = formatDigits(digits);
    setText(nextText);

    if (digits.length === 8) {
      const iso = digitsToIso(digits);
      if (iso === null) {
        setInternalError("Ngày không hợp lệ.");
        emit("");
      } else {
        setInternalError(undefined);
        emit(iso);
      }
      return;
    }

    setInternalError(undefined);
    emit("");
  };

  const handleBlur = () => {
    if (text.trim() !== "" && displayToIso(text) === null) {
      setInternalError("Ngày không hợp lệ, vui lòng nhập theo dạng dd/mm/yyyy.");
    }
    onBlur?.();
  };

  const openPicker = () => {
    const picker = pickerRef.current;
    if (picker === null || disabled) return;
    try {
      if (typeof picker.showPicker === "function") {
        picker.showPicker();
        return;
      }
    } catch {
      // Trình duyệt chặn showPicker (ví dụ iframe không có user activation).
    }
    picker.focus();
    picker.click();
  };

  const resolvedError = error ?? internalError;

  return (
    <div className="relative">
      <TextField
        id={id}
        name={name}
        label={label}
        hint={hint}
        error={resolvedError}
        optional={optional}
        required={required}
        disabled={disabled}
        value={text}
        onChange={(event) => handleTextChange(event.target.value)}
        onBlur={handleBlur}
        placeholder={placeholder}
        inputMode="numeric"
        autoComplete="off"
        aria-label={ariaLabel}
        className={className}
        rightSlot={
          <button
            type="button"
            tabIndex={-1}
            disabled={disabled}
            onClick={openPicker}
            aria-label="Chọn ngày"
            title="Chọn ngày"
            className="flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
          >
            <CalendarDays className="size-4" strokeWidth={1.9} aria-hidden />
          </button>
        }
      />
      <input
        ref={pickerRef}
        type="date"
        value={isIsoDate(value) ? value : ""}
        min={min}
        max={max}
        disabled={disabled}
        tabIndex={-1}
        aria-label={ariaLabel ?? "Chọn ngày"}
        onChange={(event) => {
          const next = event.target.value;
          setText(isoToDisplay(next));
          setInternalError(undefined);
          emit(next);
        }}
        className="pointer-events-none absolute bottom-0 left-0 h-0 w-0 opacity-0"
      />
    </div>
  );
}
