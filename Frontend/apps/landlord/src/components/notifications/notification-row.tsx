import type { NotificationItem } from "@repo/types";
import { cn } from "../../lib/cn";
import { formatDateTimeValue, formatRelative } from "../../lib/format";
import { NOTIFICATION_TYPE_META } from "../../lib/notifications";

export interface NotificationRowProps {
  item: NotificationItem;
  onSelect: (item: NotificationItem) => void;
  compact?: boolean;
  className?: string;
}

export function NotificationRow({
  item,
  onSelect,
  compact = false,
  className,
}: NotificationRowProps) {
  const meta = NOTIFICATION_TYPE_META[item.type];
  const Icon = meta.icon;

  return (
    <button
      type="button"
      onClick={() => onSelect(item)}
      className={cn(
        "group flex w-full items-start gap-3 rounded-xl px-3 text-left transition-colors outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring",
        compact ? "py-2.5" : "py-3.5",
        !item.isRead && "bg-primary/[0.035]",
        className,
      )}
    >
      <span
        className={cn(
          "mt-0.5 grid shrink-0 place-items-center rounded-xl [&_svg]:size-[17px]",
          compact ? "size-8" : "size-9",
          meta.accent,
        )}
        aria-hidden
      >
        <Icon strokeWidth={1.9} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex items-start gap-2">
          <span
            className={cn(
              "min-w-0 flex-1 text-sm leading-snug text-foreground",
              item.isRead ? "font-medium" : "font-semibold",
            )}
          >
            {item.title}
          </span>
          {!item.isRead ? (
            <span
              className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary"
              aria-label="Chưa đọc"
            />
          ) : null}
        </span>

        {item.message !== null && item.message.trim() !== "" ? (
          <span
            className={cn(
              "mt-0.5 block text-xs leading-relaxed text-muted-foreground",
              compact ? "line-clamp-2" : "line-clamp-3",
            )}
          >
            {item.message}
          </span>
        ) : null}

        <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            {meta.label}
          </span>
          <span
            className="text-[10px] text-muted-foreground/80"
            title={formatDateTimeValue(item.createdAt)}
          >
            {formatRelative(item.createdAt)}
          </span>
        </span>
      </span>
    </button>
  );
}
