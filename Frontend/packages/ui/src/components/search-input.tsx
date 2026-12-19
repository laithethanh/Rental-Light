import { Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "../lib/cn";

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  debounceMs?: number;
  className?: string;
  inputClassName?: string;
  ariaLabel?: string;
  disabled?: boolean;
  maxLength?: number;
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Tìm kiếm...",
  debounceMs = 300,
  className,
  inputClassName,
  ariaLabel,
  disabled = false,
  maxLength,
}: SearchInputProps) {
  const inputId = useId();
  const [draft, setDraft] = useState(value);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    setDraft(value);
  }, [value]);

  useEffect(() => {
    if (draft === value) return;

    const timer = window.setTimeout(() => {
      onChangeRef.current(draft);
    }, debounceMs);

    return () => window.clearTimeout(timer);
  }, [draft, value, debounceMs]);

  return (
    <div className={cn("relative min-w-[200px] flex-1 sm:max-w-sm", className)}>
      <label htmlFor={inputId} className="sr-only">
        {ariaLabel ?? placeholder}
      </label>
      <Search
        className={cn(
          "pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground",
          disabled && "opacity-50",
        )}
        strokeWidth={1.9}
        aria-hidden
      />
      <input
        id={inputId}
        type="search"
        value={draft}
        disabled={disabled}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        onChange={(event) =>
          setDraft(
            maxLength === undefined
              ? event.target.value
              : event.target.value.slice(0, maxLength),
          )
        }
        className={cn(
          "h-9 w-full rounded-lg border border-input bg-card pr-8 pl-9 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60 [&::-webkit-search-cancel-button]:appearance-none",
          inputClassName,
        )}
      />
      {draft !== "" ? (
        <button
          type="button"
          aria-label="Xoá tìm kiếm"
          disabled={disabled}
          onClick={() => {
            setDraft("");
            onChangeRef.current("");
          }}
          className="absolute top-1/2 right-2 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-3.5" strokeWidth={2} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
