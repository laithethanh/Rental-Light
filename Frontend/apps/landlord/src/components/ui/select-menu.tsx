import { Check, ChevronDown } from "lucide-react";
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/cn";

export interface SelectMenuOption {
  value: string;
  label: ReactNode;
  disabled?: boolean;
}

export interface SelectMenuProps {
  value: string;
  onChange: (value: string) => void;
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

interface MenuPosition {
  left: number;
  width: number;
  maxHeight: number;
  top?: number;
  bottom?: number;
}

const VIEWPORT_PADDING = 8;
const TRIGGER_GAP = 6;
const MENU_MIN_WIDTH = 200;
const MENU_MAX_HEIGHT = 320;

function computeMenuPosition(rect: DOMRect): MenuPosition {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const width = Math.min(
    Math.max(rect.width, MENU_MIN_WIDTH),
    Math.max(viewportWidth - VIEWPORT_PADDING * 2, MENU_MIN_WIDTH),
  );
  const left = Math.max(
    VIEWPORT_PADDING,
    Math.min(rect.left, viewportWidth - width - VIEWPORT_PADDING),
  );
  const spaceBelow = viewportHeight - rect.bottom - TRIGGER_GAP - VIEWPORT_PADDING;
  const spaceAbove = rect.top - TRIGGER_GAP - VIEWPORT_PADDING;
  const openUp = spaceBelow < MENU_MAX_HEIGHT && spaceAbove > spaceBelow;
  const available = openUp ? spaceAbove : spaceBelow;
  const maxHeight = Math.min(MENU_MAX_HEIGHT, Math.max(available, 92));

  if (openUp) {
    return {
      left,
      width,
      maxHeight,
      bottom: viewportHeight - rect.top + TRIGGER_GAP,
    };
  }

  return { left, width, maxHeight, top: rect.bottom + TRIGGER_GAP };
}

function firstEnabledIndex(options: readonly SelectMenuOption[]): number {
  return options.findIndex((option) => !option.disabled);
}

function lastEnabledIndex(options: readonly SelectMenuOption[]): number {
  for (let index = options.length - 1; index >= 0; index -= 1) {
    if (!options[index]?.disabled) return index;
  }
  return -1;
}

export const SelectMenu = forwardRef<HTMLButtonElement, SelectMenuProps>(
  function SelectMenu(
    {
      value,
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

  const selectedIndex = options.findIndex((option) => option.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const selectedLabel = selectedOption?.label ?? placeholder ?? "";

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
      const fallback =
        selectedIndex >= 0 && !options[selectedIndex]?.disabled
          ? selectedIndex
          : firstEnabledIndex(options);
      const nextActive =
        preferredIndex !== undefined && preferredIndex >= 0
          ? preferredIndex
          : fallback;
      setActiveIndex(nextActive);
      updatePosition();
      setOpen(true);
    },
    [options, selectedIndex, updatePosition],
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

  const choose = (index: number) => {
    const option = options[index];
    if (option === undefined || option.disabled) return;
    if (option.value !== value) {
      onChange(option.value);
    }
    closeMenu(true);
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
        choose(activeIndex);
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
        <span className="min-w-0 flex-1 truncate">{selectedLabel}</span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
            open && "rotate-180",
          )}
          strokeWidth={2}
          aria-hidden
        />
      </button>

      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel}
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
                  const selected = option.value === value;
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
                      onClick={() => choose(index)}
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
                      <span className="min-w-0 flex-1 truncate">
                        {option.label}
                      </span>
                      {selected ? (
                        <Check
                          className="size-4 shrink-0 text-primary"
                          strokeWidth={2.3}
                          aria-hidden
                        />
                      ) : null}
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
