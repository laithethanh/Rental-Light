import { useEffect, useRef, useState } from "react";
import { cn } from "../lib/cn";
import { TextField } from "./field";

const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;
const ID_ERROR_MESSAGE = "ID phải là số nguyên dương.";

interface ParsedIdInput {
  value: number | undefined;
  error: string | null;
}

const parseIdInput = (raw: string): ParsedIdInput => {
  const trimmed = raw.trim();

  if (trimmed === "") return { value: undefined, error: null };

  if (!POSITIVE_INT_PATTERN.test(trimmed)) {
    return { value: undefined, error: ID_ERROR_MESSAGE };
  }

  const parsed = Number(trimmed);

  return Number.isSafeInteger(parsed)
    ? { value: parsed, error: null }
    : { value: undefined, error: ID_ERROR_MESSAGE };
};

export interface PositiveIdFilterProps {
  id: string;
  label: string;
  placeholder?: string;
  value: number | undefined;
  debounceMs?: number;
  className?: string;
  onCommit: (value: number | undefined) => void;
}

export function PositiveIdFilter({
  id,
  label,
  placeholder,
  value,
  debounceMs = 450,
  className,
  onCommit,
}: PositiveIdFilterProps) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  const [error, setError] = useState<string | null>(null);
  const committedRef = useRef(value);
  const onCommitRef = useRef(onCommit);

  onCommitRef.current = onCommit;

  useEffect(() => {
    committedRef.current = value;

    setDraft((previous) => {
      if (parseIdInput(previous).value === value) return previous;

      return value === undefined ? "" : String(value);
    });
    setError(null);
  }, [value]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const parsed = parseIdInput(draft);

      if (parsed.error !== null) {
        setError(parsed.error);
        return;
      }

      setError(null);

      if (parsed.value !== committedRef.current) {
        committedRef.current = parsed.value;
        onCommitRef.current(parsed.value);
      }
    }, debounceMs);

    return () => window.clearTimeout(timeout);
  }, [draft, debounceMs]);

  const commitImmediately = () => {
    const parsed = parseIdInput(draft);

    if (parsed.error !== null) {
      setError(parsed.error);
      return;
    }

    setError(null);
    setDraft(parsed.value === undefined ? "" : String(parsed.value));

    if (parsed.value !== committedRef.current) {
      committedRef.current = parsed.value;
      onCommitRef.current(parsed.value);
    }
  };

  return (
    <div className={cn("w-full", className)}>
      <TextField
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        error={error ?? undefined}
        onChange={(event) => {
          setDraft(event.target.value);
          if (error !== null) setError(null);
        }}
        onBlur={commitImmediately}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commitImmediately();
          } else if (event.key === "Escape") {
            event.preventDefault();
            setDraft(value === undefined ? "" : String(value));
            setError(null);
          }
        }}
        className="h-9 w-full text-sm tabular-nums"
      />
    </div>
  );
}
