import { Check, ChevronDown } from "lucide-react";
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/cn";
import {
  computeMenuPosition,
  firstEnabledIndex,
  lastEnabledIndex,
  MENU_MAX_HEIGHT,
  MENU_MIN_WIDTH,
  type MenuPosition,
  type SelectMenuOption,
} from "./select-menu-utils";

export interface MultiSelectMenuProps {
  values: readonly string[];
  onChange: (values: string[]) => void;
  options: readonly SelectMenuOption[];
  ariaLabel: string;
  id?: string;
  name?: string;
  className?: string;
  menuClassName?: string;
  disabled?: boolean;
  placeholder?: string;
  onBlur?: () => void;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
}

export const MultiSelectMenu = forwardRef<HTMLButtonElement, MultiSelectMenuProps>(
  function MultiSelectMenu(
    {
      values,
      onChange,
      options,
      ariaLabel,
      id,
      name,
      className,
      menuClassName,
      disabled = false,
      placeholder,
      onBlur,
      "aria-describedby": ariaDescribedBy,
      "aria-invalid": ariaInvalid,
      "aria-required": ariaRequired,
    },
    forwardedRef,
  ) {
    const listboxId = useId();
    const triggerRef = useRef<HTMLButtonElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const setTriggerRef = useCallback(
      (node: HTMLButtonElement | null) => {
        triggerRef.current = node;
        if (typeof forwardedRef === "function") {
          forwardedRef(node);
          return;
        }
        if (forwardedRef !== null) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef],
    );
    const [open, setOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);
    const [position, setPosition] = useState<MenuPosition>({
      left: 0,
      width: MENU_MIN_WIDTH,
      maxHeight: MENU_MAX_HEIGHT,
    });

    const selectedSet = useMemo(() => new Set(values), [values]);
    const selectedLabels = useMemo(
      () =>
        values
          .map((value) => options.find((option) => option.value === value))
          .filter((option): option is SelectMenuOption => option !== undefined)
          .map((option) => option.label),
      [options, values],
    );
    const triggerLabel =
      values.length === 0
        ? placeholder ?? ""
        : selectedLabels.length === 0
          ? `${values.length} mục đã chọn`
          : selectedLabels.every((label) => typeof label === "string")
            ? selectedLabels.join(", ")
            : `${values.length} mục đã chọn`;

    const updatePosition = useCallback(() => {
      const trigger = triggerRef.current;
      if (trigger === null) return;
      setPosition(computeMenuPosition(trigger.getBoundingClientRect()));
    }, []);

    const closeMenu = useCallback((restoreFocus = false) => {
      setOpen(false);
      if (restoreFocus) {
        triggerRef.current?.focus();
      }
    }, []);

    const openMenu = useCallback(
      (preferredIndex?: number) => {
        const firstSelected = options.findIndex(
          (option) => !option.disabled && selectedSet.has(option.value),
        );
        const fallback = firstSelected >= 0 ? firstSelected : firstEnabledIndex(options);
        const nextActive =
          preferredIndex !== undefined && preferredIndex >= 0
            ? preferredIndex
            : fallback;
        setActiveIndex(nextActive);
        updatePosition();
        setOpen(true);
      },
      [options, selectedSet, updatePosition],
    );

    useEffect(() => {
      if (!open) return;

      const handlePointerDown = (event: MouseEvent | TouchEvent) => {
        const target = event.target;
        if (!(target instanceof Node)) return;
        if (triggerRef.current?.contains(target)) return;
        if (menuRef.current?.contains(target)) return;
        closeMenu();
      };

      const handleViewportChange = () => {
        updatePosition();
      };

      document.addEventListener("mousedown", handlePointerDown);
      document.addEventListener("touchstart", handlePointerDown);
      window.addEventListener("resize", handleViewportChange);
      window.addEventListener("scroll", handleViewportChange, true);
      return () => {
        document.removeEventListener("mousedown", handlePointerDown);
        document.removeEventListener("touchstart", handlePointerDown);
        window.removeEventListener("resize", handleViewportChange);
        window.removeEventListener("scroll", handleViewportChange, true);
      };
    }, [open, closeMenu, updatePosition]);

    useEffect(() => {
      if (!open || activeIndex < 0) return;
      const option = menuRef.current?.querySelector<HTMLElement>(
        `[data-option-index="${activeIndex}"]`,
      );
      option?.scrollIntoView({ block: "nearest" });
    }, [open, activeIndex]);

    const moveActive = (direction: 1 | -1) => {
      if (options.length === 0) return;
      setActiveIndex((current) => {
        let next = current;
        for (let step = 0; step < options.length; step += 1) {
          next = (next + direction + options.length) % options.length;
          if (!options[next]?.disabled) return next;
        }
        return current;
      });
    };

    const toggle = (index: number) => {
      const option = options[index];
      if (option === undefined || option.disabled) return;
      const next = new Set(values);
      if (next.has(option.value)) {
        next.delete(option.value);
      } else {
        next.add(option.value);
      }
      onChange(
        options
          .filter((item) => next.has(item.value))
          .map((item) => item.value),
      );
    };

    const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;

      if (!open) {
        if (
          event.key === "ArrowDown" ||
          event.key === "ArrowUp" ||
          event.key === "Enter" ||
          event.key === " "
        ) {
          event.preventDefault();
          openMenu();
        }
        return;
      }

      switch (event.key) {
        case "ArrowDown":
          event.preventDefault();
          moveActive(1);
          break;
        case "ArrowUp":
          event.preventDefault();
          moveActive(-1);
          break;
        case "Home":
          event.preventDefault();
          setActiveIndex(firstEnabledIndex(options));
          break;
        case "End":
          event.preventDefault();
          setActiveIndex(lastEnabledIndex(options));
          break;
        case "Enter":
        case " ":
          event.preventDefault();
          toggle(activeIndex);
          break;
        case "Escape":
          event.preventDefault();
          closeMenu(true);
          break;
        case "Tab":
          closeMenu();
          break;
        default:
          break;
      }
    };

    const activeOption =
      open && activeIndex >= 0 ? options[activeIndex] : undefined;
    const activeDescendantId =
      activeOption !== undefined ? `${listboxId}-opt-${activeIndex}` : undefined;

    return (
      <>
        <button
          ref={setTriggerRef}
          id={id}
          name={name}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listboxId : undefined}
          aria-activedescendant={activeDescendantId}
          aria-label={ariaLabel}
          aria-describedby={ariaDescribedBy}
          aria-invalid={ariaInvalid || undefined}
          aria-required={ariaRequired || undefined}
          onBlur={onBlur}
          disabled={disabled}
          onClick={() => {
            if (open) {
              closeMenu();
            } else {
              openMenu();
            }
          }}
          onKeyDown={handleKeyDown}
          className={cn(
            "inline-flex h-9 min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-sm text-foreground shadow-sm transition-colors outline-none hover:border-primary/50 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-70",
            open && "border-primary ring-2 ring-ring/30",
            className,
          )}
        >
          <span
            className={cn(
              "min-w-0 flex-1 truncate",
              values.length === 0 && "text-muted-foreground",
            )}
          >
            {triggerLabel}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {values.length > 0 ? (
              <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary tabular-nums">
                {values.length}
              </span>
            ) : null}
            <ChevronDown
              className={cn(
                "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
                open && "rotate-180",
              )}
              strokeWidth={2}
              aria-hidden
            />
          </span>
        </button>

        {open
          ? createPortal(
              <div
                ref={menuRef}
                id={listboxId}
                role="listbox"
                aria-label={ariaLabel}
                aria-multiselectable="true"
                style={{
                  position: "fixed",
                  left: position.left,
                  top: position.top,
                  bottom: position.bottom,
                  width: position.width,
                  maxHeight: position.maxHeight,
                }}
                onMouseDown={(event) => event.preventDefault()}
                className={cn(
                  "z-[130] overflow-y-auto rounded-xl border border-border bg-card p-1.5 text-card-foreground shadow-pop outline-none animate-console-scale-in",
                  position.bottom !== undefined ? "origin-bottom" : "origin-top",
                  menuClassName,
                )}
              >
                {options.length === 0 ? (
                  <p className="px-2.5 py-2 text-sm text-muted-foreground">
                    Không có lựa chọn
                  </p>
                ) : (
                  options.map((option, index) => {
                    const selected = selectedSet.has(option.value);
                    const active = index === activeIndex;
                    return (
                      <button
                        key={`${option.value}-${index}`}
                        id={`${listboxId}-opt-${index}`}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        disabled={option.disabled}
                        data-option-index={index}
                        title={typeof option.label === "string" ? option.label : undefined}
                        onMouseEnter={() => {
                          if (!option.disabled) setActiveIndex(index);
                        }}
                        onClick={() => toggle(index)}
                        className={cn(
                          "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors outline-none",
                          option.disabled && "cursor-not-allowed opacity-50",
                          active
                            ? "bg-accent text-accent-foreground"
                            : selected
                              ? "bg-accent/50 text-accent-foreground"
                              : "text-foreground",
                          selected && "font-semibold",
                        )}
                      >
                        <span
                          aria-hidden
                          className={cn(
                            "flex size-4 shrink-0 items-center justify-center rounded border transition-colors",
                            selected
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-input bg-card",
                          )}
                        >
                          {selected ? (
                            <Check className="size-3" strokeWidth={2.6} />
                          ) : null}
                        </span>
                        <span className="min-w-0 flex-1 truncate">
                          {option.label}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>,
              document.body,
            )
          : null}
      </>
    );
  },
);
