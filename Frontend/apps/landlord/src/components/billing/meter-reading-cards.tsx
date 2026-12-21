import { History } from "lucide-react";
import { formatMeterValue, READING_TYPE_LABEL } from "../../lib/billing";
import { cn } from "../../lib/cn";
import { SelectMenu } from "../ui/select-menu";
import { ReadingImageButton } from "./reading-image-button";
import {
  type ReadingDraft,
  type ReadingDraftPatch,
  readingDraftStatus,
  readingDraftUsage,
} from "./reading-draft";
import { READING_STATUS_META } from "./reading-status-meta";

const inputClass =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground tabular-nums outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60";

export interface MeterReadingCardsProps {
  drafts: readonly ReadingDraft[];
  disabled?: boolean;
  onPatch: (roomId: number, patch: ReadingDraftPatch) => void;
  onOpenHistory: (roomId: number) => void;
}

export function MeterReadingCards({
  drafts,
  disabled = false,
  onPatch,
  onOpenHistory,
}: MeterReadingCardsProps) {
  return (
    <ul className="space-y-3 md:hidden">
      {drafts.map((draft) => {
        const status = readingDraftStatus(draft);
        const usage = readingDraftUsage(draft);
        const meta = READING_STATUS_META[status];

        return (
          <li
            key={draft.roomId}
            className={cn(
              "surface-panel p-3.5",
              status === "error" ? "border-destructive/40" : undefined,
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-foreground">
                  Phòng {draft.roomNumber}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {READING_TYPE_LABEL[draft.readingType]}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
                    meta.className,
                  )}
                >
                  {meta.label}
                </span>
                <button
                  type="button"
                  aria-label={`Lịch sử chỉ số phòng ${draft.roomNumber}`}
                  onClick={() => onOpenHistory(draft.roomId)}
                  className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <History className="size-4" strokeWidth={1.8} aria-hidden />
                </button>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Chỉ số cũ{draft.oldValueLocked ? " (kỳ trước)" : ""}
                </span>
                <input
                  aria-label={`Chỉ số cũ phòng ${draft.roomNumber}`}
                  inputMode="decimal"
                  className={inputClass}
                  value={draft.oldValue}
                  disabled={disabled || draft.oldValueLocked}
                  title={
                    draft.oldValueLocked
                      ? "Chỉ số cũ được lấy từ kỳ trước, không thể sửa."
                      : undefined
                  }
                  placeholder="0"
                  onChange={(event) =>
                    onPatch(draft.roomId, { oldValue: event.target.value })
                  }
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-muted-foreground">
                  Chỉ số mới
                </span>
                <input
                  aria-label={`Chỉ số mới phòng ${draft.roomNumber}`}
                  inputMode="decimal"
                  aria-invalid={draft.error !== null}
                  aria-describedby={
                    draft.error !== null
                      ? `reading-card-error-${draft.roomId}`
                      : undefined
                  }
                  className={cn(
                    inputClass,
                    draft.error !== null &&
                      "border-destructive focus-visible:border-destructive",
                  )}
                  value={draft.newValue}
                  disabled={disabled}
                  placeholder="0"
                  onChange={(event) =>
                    onPatch(draft.roomId, { newValue: event.target.value })
                  }
                />
                {draft.error !== null ? (
                  <span
                    id={`reading-card-error-${draft.roomId}`}
                    className="mt-1 block text-xs leading-snug text-destructive"
                  >
                    {draft.error}
                  </span>
                ) : null}
              </label>
            </div>

            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg bg-muted/50 px-3 py-2">
              <span className="text-xs text-muted-foreground">Sử dụng</span>
              <span className="text-sm font-semibold text-foreground tabular-nums">
                {usage === null ? "—" : formatMeterValue(usage)}
              </span>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <SelectMenu
                ariaLabel={`Loại ghi phòng ${draft.roomNumber}`}
                className="h-9 flex-1"
                value={draft.readingType}
                disabled={disabled}
                onChange={(value) =>
                  onPatch(draft.roomId, {
                    readingType: value as ReadingDraft["readingType"],
                  })
                }
                options={[
                  { value: "monthly", label: READING_TYPE_LABEL.monthly },
                  { value: "move_in", label: READING_TYPE_LABEL.move_in },
                  { value: "move_out", label: READING_TYPE_LABEL.move_out },
                ]}
              />

              <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border px-2.5 text-xs font-medium text-foreground">
                <input
                  type="checkbox"
                  className="size-3.5 accent-primary disabled:opacity-60"
                  checked={draft.isMeterReset}
                  disabled={disabled}
                  onChange={(event) =>
                    onPatch(draft.roomId, {
                      isMeterReset: event.target.checked,
                    })
                  }
                />
                Reset
              </label>

              <ReadingImageButton
                mediaId={draft.imageMediaId}
                disabled={disabled}
                onChange={(mediaId) =>
                  onPatch(draft.roomId, { imageMediaId: mediaId })
                }
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
