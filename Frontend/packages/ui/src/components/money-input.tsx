import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from "react";
import { TextField } from "./field";

const stripLeadingZeros = (digits: string): string =>
  digits === "" ? "" : digits.replace(/^0+(?=\d)/, "");

const groupThousands = (digits: string): string =>
  digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export function formatMoneyInputDisplay(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed === "") return "";

  const dotIndex = trimmed.indexOf(".");
  const integerRaw =
    dotIndex === -1 ? trimmed : trimmed.slice(0, dotIndex);
  const fractionRaw =
    dotIndex === -1 ? "" : trimmed.slice(dotIndex + 1);

  const integerDigits = stripLeadingZeros(integerRaw.replace(/\D/g, ""));
  const fractionDigits = fractionRaw.replace(/\D/g, "").slice(0, 2).replace(/0+$/, "");

  if (integerDigits === "" && fractionDigits === "") return "";

  const displayInteger = integerDigits === "" ? "0" : groupThousands(integerDigits);

  return fractionDigits === ""
    ? displayInteger
    : `${displayInteger},${fractionDigits}`;
}

interface ParsedMoneyDraft {
  raw: string;
  display: string;
  caretTokens: number;
}

const parseMoneyDraft = (input: string, caret: number): ParsedMoneyDraft => {
  const clean = input.replace(/[^\d.,]/g, "");
  const commaIndex = clean.indexOf(",");
  const integerPart = commaIndex === -1 ? clean : clean.slice(0, commaIndex);
  const fractionPart = commaIndex === -1 ? "" : clean.slice(commaIndex + 1);
  const hasComma = commaIndex !== -1;

  const integerDigits = stripLeadingZeros(
    integerPart.replace(/\./g, "").replace(/\D/g, ""),
  );
  const fractionDigits = fractionPart.replace(/\D/g, "").slice(0, 2);

  const raw =
    fractionDigits !== ""
      ? `${integerDigits === "" ? "0" : integerDigits}.${fractionDigits}`
      : integerDigits;

  const displayInteger =
    integerDigits === ""
      ? hasComma
        ? "0"
        : ""
      : groupThousands(integerDigits);
  const display = hasComma
    ? `${displayInteger},${fractionDigits}`
    : displayInteger;

  const prefix = input.slice(0, caret);
  let caretTokens = 0;
  let sawComma = false;

  for (const char of prefix) {
    if (char >= "0" && char <= "9") {
      caretTokens += 1;
    } else if (char === "," && !sawComma) {
      sawComma = true;
      caretTokens += 1;
    }
  }

  return { raw, display, caretTokens };
};

const caretIndexForTokens = (display: string, tokens: number): number => {
  if (tokens <= 0) return 0;

  let seen = 0;
  let sawComma = false;

  for (let index = 0; index < display.length; index += 1) {
    const char = display[index];
    if (char !== undefined && char >= "0" && char <= "9") {
      seen += 1;
    } else if (char === "," && !sawComma) {
      sawComma = true;
      seen += 1;
    }

    if (seen >= tokens) return index + 1;
  }

  return display.length;
};

export interface MoneyInputProps {
  value: string;
  onValueChange: (raw: string) => void;
  id?: string;
  name?: string;
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  action?: ReactNode;
  optional?: boolean;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  currencySymbol?: string;
  className?: string;
  ariaLabel?: string;
  onBlur?: () => void;
}

export const MoneyInput = forwardRef<HTMLInputElement, MoneyInputProps>(
  function MoneyInput(
    {
      value,
      onValueChange,
      id,
      name,
      label,
      hint,
      error,
      action,
      optional,
      required,
      disabled = false,
      placeholder,
      currencySymbol = "₫",
      className,
      ariaLabel,
      onBlur,
    },
    ref,
  ) {
    const innerRef = useRef<HTMLInputElement | null>(null);
    const lastRawRef = useRef(value);
    const pendingCaretRef = useRef<number | null>(null);
    const [display, setDisplay] = useState(() =>
      formatMoneyInputDisplay(value),
    );

    useEffect(() => {
      if (value === lastRawRef.current) return;

      lastRawRef.current = value;
      pendingCaretRef.current = null;
      setDisplay(formatMoneyInputDisplay(value));
    }, [value]);

    const setRefs = useCallback(
      (node: HTMLInputElement | null) => {
        innerRef.current = node;

        if (typeof ref === "function") {
          ref(node);
        } else if (ref !== null) {
          ref.current = node;
        }
      },
      [ref],
    );

    const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
      const input = event.currentTarget;
      const caret = input.selectionStart ?? input.value.length;
      const parsed = parseMoneyDraft(input.value, caret);

      if (parsed.raw !== lastRawRef.current) {
        lastRawRef.current = parsed.raw;
        onValueChange(parsed.raw);
      }

      if (parsed.display !== display) {
        setDisplay(parsed.display);
        if (input.value !== parsed.display) {
          input.value = parsed.display;
        }
      } else if (input.value !== parsed.display) {
        input.value = parsed.display;
      }

      pendingCaretRef.current = caretIndexForTokens(
        parsed.display,
        parsed.caretTokens,
      );

      requestAnimationFrame(() => {
        const node = innerRef.current;
        const nextCaret = pendingCaretRef.current;
        pendingCaretRef.current = null;

        if (node === null || nextCaret === null) return;
        if (document.activeElement !== node) return;

        node.setSelectionRange(nextCaret, nextCaret);
      });
    };

    return (
      <TextField
        ref={setRefs}
        id={id}
        name={name}
        label={label}
        hint={hint}
        error={error}
        action={action}
        optional={optional}
        required={required}
        disabled={disabled}
        value={display}
        onChange={handleChange}
        onBlur={onBlur}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={className}
        rightSlot={
          <span className="pr-2 text-xs text-muted-foreground">
            {currencySymbol}
          </span>
        }
      />
    );
  },
);
