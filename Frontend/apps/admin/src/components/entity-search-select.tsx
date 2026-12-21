import { cn } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { EntityPickerOption } from "../lib/entity-picker";

export interface EntitySearchSelectProps {
  id?: string;
  label: string;
  placeholder: string;
  searchPlaceholder?: string;
  clearLabel?: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  queryKey: (search: string) => readonly unknown[];
  loadOptions: (search: string) => Promise<EntityPickerOption[]>;
  resolveSelected?: (id: number) => Promise<EntityPickerOption>;
  className?: string;
}

export function EntitySearchSelect({
  id,
  label,
  placeholder,
  searchPlaceholder = "Tìm theo tên, SĐT hoặc email…",
  clearLabel,
  value,
  onChange,
  queryKey,
  loadOptions,
  resolveSelected,
  className,
}: EntitySearchSelectProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const listboxId = `${inputId}-listbox`;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selected, setSelected] = useState<EntityPickerOption | null>(null);

  useEffect(() => {
    if (!open) return;

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (
        rootRef.current !== null &&
        !rootRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () =>
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);

    return () => window.clearTimeout(timer);
  }, [open, search]);

  const query = useQuery({
    queryKey: queryKey(debouncedSearch),
    queryFn: () => loadOptions(debouncedSearch),
    enabled: open,
    placeholderData: (previous) => previous,
    staleTime: 30_000,
  });

  const needsResolve =
    resolveSelected !== undefined &&
    value !== undefined &&
    selected?.id !== value;
  const resolveQuery = useQuery({
    queryKey: [...queryKey(""), "selected", value] as const,
    queryFn: async () => {
      if (resolveSelected === undefined || value === undefined) return null;

      return resolveSelected(value);
    },
    enabled: needsResolve,
    staleTime: 60_000,
    retry: false,
  });

  const options = query.data ?? [];
  const resolvedOption =
    value === undefined
      ? null
      : selected?.id === value
        ? selected
        : resolveQuery.data !== undefined &&
            resolveQuery.data !== null &&
            resolveQuery.data.id === value
          ? resolveQuery.data
          : null;
  const selectedOption =
    value === undefined
      ? null
      : (resolvedOption ?? { id: value, label: `#${value}` });

  const openDropdown = () => {
    setSearch("");
    setDebouncedSearch("");
    setOpen(true);
  };

  const toggleDropdown = () => {
    if (open) {
      setOpen(false);
    } else {
      openDropdown();
    }
  };

  const selectOption = (option: EntityPickerOption | undefined) => {
    setSelected(option ?? null);
    onChange(option?.id);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={cn("relative w-full sm:w-56", className)}>
      <button
        ref={triggerRef}
        id={inputId}
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={listboxId}
        onClick={toggleDropdown}
        onKeyDown={handleTriggerKeyDown}
        className={cn(
          "flex h-9 w-full items-center gap-2 rounded-lg border border-input bg-card px-3 text-left text-sm text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30",
          value !== undefined && "pr-14",
        )}
      >
        <span
          className={cn(
            "min-w-0 flex-1 truncate",
            selectedOption === null && "text-muted-foreground",
          )}
        >
          {selectedOption === null ? placeholder : selectedOption.label}
        </span>
        {value !== undefined ? (
          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
            #{value}
          </span>
        ) : null}
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
          aria-hidden
        />
      </button>

      {value !== undefined ? (
        <button
          type="button"
          aria-label={`Xóa lựa chọn ${label.toLowerCase()}`}
          onClick={() => {
            setSelected(null);
            onChange(undefined);
          }}
          className="absolute top-1/2 right-7 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-3.5" strokeWidth={2} aria-hidden />
        </button>
      ) : null}

      {open ? (
        <div className="absolute top-full left-0 z-50 mt-1 w-full min-w-[280px] overflow-hidden rounded-xl border border-border bg-card shadow-lg">
          <div className="border-b border-border p-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <input
                type="search"
                autoFocus
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={searchPlaceholder}
                aria-label={`Tìm ${label.toLowerCase()}`}
                aria-controls={listboxId}
                aria-autocomplete="list"
                className="h-8 w-full rounded-md border border-input bg-background pr-2 pl-8 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 [&::-webkit-search-cancel-button]:appearance-none"
              />
            </div>
          </div>

          <div
            id={listboxId}
            role="listbox"
            aria-label={label}
            className="max-h-64 overflow-y-auto p-1"
          >
            {clearLabel !== undefined ? (
              <button
                type="button"
                role="option"
                aria-selected={value === undefined}
                onClick={() => selectOption(undefined)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="min-w-0 flex-1 truncate">{clearLabel}</span>
                {value === undefined ? (
                  <Check className="size-4 shrink-0" aria-hidden />
                ) : null}
              </button>
            ) : null}

            {query.isError ? (
              <p className="px-2.5 py-3 text-sm text-destructive">
                Không thể tải danh sách. Vui lòng thử lại.
              </p>
            ) : query.isPending ? (
              <div className="flex items-center gap-2 px-2.5 py-3 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Đang tải…
              </div>
            ) : options.length === 0 ? (
              <p className="px-2.5 py-3 text-sm text-muted-foreground">
                Không tìm thấy kết quả phù hợp.
              </p>
            ) : (
              options.map((option) => {
                const isSelected = option.id === value;

                return (
                  <button
                    key={option.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectOption(option)}
                    className={cn(
                      "flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected && "bg-muted/60",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {option.label}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        #{option.id}
                        {option.hint !== undefined ? ` · ${option.hint}` : ""}
                      </span>
                    </span>
                    {isSelected ? (
                      <Check
                        className="mt-0.5 size-4 shrink-0 text-primary"
                        aria-hidden
                      />
                    ) : null}
                  </button>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
