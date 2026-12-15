import {
  useEffect,
  useRef,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { cn } from "../../lib/cn";

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  autoFocus?: boolean;
  length?: number;
}

export function OtpInput({
  value,
  onChange,
  disabled = false,
  invalid = false,
  autoFocus = false,
  length = 6,
}: OtpInputProps) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (autoFocus) {
      refs.current[0]?.focus();
    }
  }, [autoFocus]);

  const chars: string[] = [];
  for (let index = 0; index < length; index += 1) {
    chars.push(value[index] ?? "");
  }

  const commit = (index: number, digit: string) => {
    const next = chars.slice();
    next[index] = digit;
    onChange(next.join("").replace(/\s/g, "").slice(0, length));
  };

  const focusAt = (index: number) => {
    const target = refs.current[Math.max(0, Math.min(index, length - 1))];
    target?.focus();
    target?.select();
  };

  const handleChange = (index: number, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    if (digits === "") {
      commit(index, "");
      return;
    }

    if (digits.length > 1) {
      const merged = (chars.slice(0, index).join("") + digits).slice(0, length);
      onChange(merged);
      focusAt(merged.length);
      return;
    }

    commit(index, digits);
    focusAt(index + 1);
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace") {
      if (chars[index] !== "") {
        commit(index, "");
      } else {
        commit(index - 1, "");
        focusAt(index - 1);
      }
      event.preventDefault();
      return;
    }

    if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusAt(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusAt(index + 1);
    } else if (event.key === "Delete") {
      commit(index, "");
      event.preventDefault();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const digits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, length);

    if (digits === "") return;

    onChange(digits);
    focusAt(digits.length);
  };

  return (
    <div className="grid grid-cols-6 gap-2" role="group" aria-label="Mã xác thực 6 chữ số">
      {Array.from({ length }, (_, index) => (
        <input
          key={index}
          ref={(node) => {
            refs.current[index] = node;
          }}
          value={chars[index]}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          onFocus={(event) => event.currentTarget.select()}
          disabled={disabled}
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={1}
          autoComplete={index === 0 ? "one-time-code" : "off"}
          aria-label={`Chữ số thứ ${index + 1}`}
          aria-invalid={invalid ? true : undefined}
          className={cn(
            "h-13 min-w-0 rounded-xl border bg-card text-center text-xl font-bold text-foreground shadow-sm outline-none transition-all duration-200 hover:border-input focus:border-primary focus:ring-4 focus:ring-primary/15 disabled:cursor-not-allowed disabled:opacity-60",
            invalid
              ? "border-destructive/60 focus:border-destructive focus:ring-destructive/15"
              : "border-input/60",
          )}
        />
      ))}
    </div>
  );
}
