import { Button, SegmentedControl, TextField, cn } from "@repo/ui";
import { CalendarDays, Check, ChevronDown } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  PERIOD_OPTIONS,
  presetDateOnlyRange,
  type DateOnlyRange,
  type FixedPeriodPreset,
  type PeriodPreset,
} from "./period";

export interface PeriodFilterProps {
  value: PeriodPreset;
  customRange: DateOnlyRange | null;
  onPresetChange: (preset: FixedPeriodPreset) => void;
  onCustomChange: (range: DateOnlyRange) => void;
}

const SEGMENT_ITEMS = PERIOD_OPTIONS.map((option) => ({
  value: option.value,
  label: option.label,
}));

const isFixedPreset = (value: string): value is FixedPeriodPreset =>
  value === "7d" || value === "30d" || value === "90d";

export function PeriodFilter({
  value,
  customRange,
  onPresetChange,
  onCustomChange,
}: PeriodFilterProps) {
  const [open, setOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState("");
  const [draftTo, setDraftTo] = useState("");
  const wrapperRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const fromInputRef = useRef<HTMLInputElement>(null);
  const dialogId = useId();

  useEffect(() => {
    if (!open) return;
    fromInputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (
        wrapperRef.current !== null &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const trimmedFrom = draftFrom.trim();
  const trimmedTo = draftTo.trim();
  const rangeError =
    trimmedFrom !== "" && trimmedTo !== "" && trimmedFrom > trimmedTo
      ? "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc."
      : null;
  const canApply =
    trimmedFrom !== "" && trimmedTo !== "" && rangeError === null;

  const togglePopover = () => {
    if (open) {
      setOpen(false);
      return;
    }

    const seedPreset: FixedPeriodPreset = value === "custom" ? "30d" : value;
    const seed = customRange ?? presetDateOnlyRange(seedPreset);

    setDraftFrom(seed.from);
    setDraftTo(seed.to);
    setOpen(true);
  };

  const handlePresetChange = (next: string) => {
    if (!isFixedPreset(next)) return;
    setOpen(false);
    onPresetChange(next);
  };

  const applyCustomRange = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canApply) return;

    onCustomChange({ from: trimmedFrom, to: trimmedTo });
    setOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div
      ref={wrapperRef}
      className="relative flex max-w-[calc(100vw-2rem)] flex-wrap items-center gap-2 sm:max-w-none"
    >
      <SegmentedControl
        items={SEGMENT_ITEMS}
        value={value === "custom" ? "" : value}
        onValueChange={handlePresetChange}
        ariaLabel="Khoảng thời gian thống kê"
      />
      <Button
        ref={triggerRef}
        variant="outline"
        size="md"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? dialogId : undefined}
        leftIcon={<CalendarDays aria-hidden="true" />}
        rightIcon={
          <ChevronDown
            className={cn("transition-transform", open && "rotate-180")}
            aria-hidden="true"
          />
        }
        onClick={togglePopover}
        className={cn(
          "h-10 gap-1.5 px-3",
          value === "custom" &&
            "border-admin-accent/60 bg-admin-accent-soft text-admin-accent-strong hover:bg-admin-accent-soft/80",
        )}
      >
        Tùy chọn
      </Button>

      {open ? (
        <div
          id={dialogId}
          role="dialog"
          aria-label="Chọn khoảng ngày tùy chọn"
          className="animate-console-scale-in absolute top-full left-0 z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card p-4 shadow-pop sm:right-0 sm:left-auto"
        >
          <p className="text-sm font-semibold text-foreground">
            Khoảng ngày tùy chọn
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            Chọn ngày bắt đầu và kết thúc để xem số liệu phát sinh.
          </p>

          <form onSubmit={applyCustomRange} className="mt-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <TextField
                ref={fromInputRef}
                label="Từ ngày"
                type="date"
                value={draftFrom}
                max={draftTo !== "" ? draftTo : undefined}
                onChange={(event) => setDraftFrom(event.target.value)}
              />
              <TextField
                label="Đến ngày"
                type="date"
                value={draftTo}
                min={draftFrom !== "" ? draftFrom : undefined}
                onChange={(event) => setDraftTo(event.target.value)}
              />
            </div>

            {rangeError !== null ? (
              <p
                role="alert"
                className="mt-3 text-xs font-medium text-destructive"
              >
                {rangeError}
              </p>
            ) : null}

            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={!canApply}
                leftIcon={<Check aria-hidden="true" />}
              >
                Áp dụng
              </Button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
