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
  "h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm text-foreground tabular-nums outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60";

export interface MeterReadingGridProps {
  drafts: readonly ReadingDraft[];
  disabled?: boolean;
  onPatch: (roomId: number, patch: ReadingDraftPatch) => void;
  onOpenHistory: (roomId: number) => void;
}

export function MeterReadingGrid({
  drafts,
  disabled = false,
  onPatch,
  onOpenHistory,
}: MeterReadingGridProps) {
  return (
    <div className="surface-panel hidden overflow-x-auto md:block">
      <table className="w-full min-w-[860px] border-collapse text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
            <th className="px-3 py-2.5">Phòng</th>
            <th className="px-3 py-2.5">Chỉ số cũ</th>
            <th className="px-3 py-2.5">Chỉ số mới</th>
            <th className="px-3 py-2.5">Sử dụng</th>
            <th className="px-3 py-2.5">Loại ghi</th>
            <th className="px-3 py-2.5 text-center">Reset</th>
            <th className="px-3 py-2.5 text-center">Ảnh</th>
            <th className="px-3 py-2.5">Trạng thái</th>
            <th className="px-3 py-2.5" />
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {drafts.map((draft) => {
            const status = readingDraftStatus(draft);
            const usage = readingDraftUsage(draft);
            const meta = READING_STATUS_META[status];

            return (
              <tr
                key={draft.roomId}
                className={cn(
                  "align-top transition-colors",
                  status === "error" ? "bg-destructive/[0.04]" : undefined,
                )}
              >
                <td className="px-3 py-2.5">
                  <p className="font-semibold text-foreground">
                    Phòng {draft.roomNumber}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {READING_TYPE_LABEL[draft.readingType]}
                  </p>
                </td>
                <td className="px-3 py-2.5">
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
                  {draft.oldValueLocked ? (
                    <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                      Lấy từ kỳ trước
                    </p>
                  ) : null}
                </td>
                <td className="px-3 py-2.5">
                  <input
                    aria-label={`Chỉ số mới phòng ${draft.roomNumber}`}
                    inputMode="decimal"
                    aria-invalid={draft.error !== null}
                    aria-describedby={
                      draft.error !== null
                        ? `reading-error-${draft.roomId}`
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
                    <p
                      id={`reading-error-${draft.roomId}`}
                      className="mt-1 max-w-[12rem] text-xs leading-snug text-destructive"
                    >
                      {draft.error}
                    </p>
                  ) : null}
                </td>
                <td className="px-3 py-2.5">
                  <span className="inline-flex h-9 items-center font-semibold text-foreground tabular-nums">
                    {usage === null ? "—" : formatMeterValue(usage)}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <SelectMenu
                    ariaLabel={`Loại ghi phòng ${draft.roomNumber}`}
                    className="w-full"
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
                </td>
                <td className="px-3 py-2.5 text-center">
                  <input
                    type="checkbox"
                    aria-label={`Reset đồng hồ phòng ${draft.roomNumber}`}
                    className="size-4 accent-primary disabled:opacity-60"
                    checked={draft.isMeterReset}
                    disabled={disabled}
                    onChange={(event) =>
                      onPatch(draft.roomId, {
                        isMeterReset: event.target.checked,
                      })
                    }
                  />
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex justify-center">
                    <ReadingImageButton
                      mediaId={draft.imageMediaId}
                      disabled={disabled}
                      onChange={(mediaId) =>
                        onPatch(draft.roomId, { imageMediaId: mediaId })
                      }
                    />
                  </div>
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
                      meta.className,
                    )}
                  >
                    {meta.label}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <button
                    type="button"
                    aria-label={`Lịch sử chỉ số phòng ${draft.roomNumber}`}
                    onClick={() => onOpenHistory(draft.roomId)}
                    className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <History className="size-4" strokeWidth={1.8} aria-hidden />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
