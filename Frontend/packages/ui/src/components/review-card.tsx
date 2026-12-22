import { MessageSquareReply } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Avatar } from "./avatar";
import { DateTimeText } from "./date-time-text";
import { RatingStars } from "./rating-stars";

export interface ReviewCardProps {
  authorName: string | null;
  rating: number;
  comment: string | null;
  createdAt: string;
  landlordReply?: string | null;
  repliedAt?: string | null;
  status?: "visible" | "hidden";
  actions?: ReactNode;
  footer?: ReactNode;
  className?: string;
}

export function ReviewCard({
  authorName,
  rating,
  comment,
  createdAt,
  landlordReply,
  repliedAt,
  status,
  actions,
  footer,
  className,
}: ReviewCardProps) {
  const name = authorName?.trim() || "Người thuê";

  return (
    <article
      className={cn(
        "rounded-xl border border-border bg-card p-4 text-card-foreground",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <Avatar name={name} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-sm font-semibold text-foreground">{name}</p>
            {status === "hidden" ? (
              <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                Đã ẩn
              </span>
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <RatingStars value={rating} size="sm" />
            <span className="text-xs text-muted-foreground">
              <DateTimeText value={createdAt} mode="date" />
            </span>
          </div>
          {comment !== null && comment.trim() !== "" ? (
            <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-foreground">
              {comment}
            </p>
          ) : null}

          {landlordReply !== null &&
          landlordReply !== undefined &&
          landlordReply.trim() !== "" ? (
            <div className="mt-3 rounded-lg border border-border bg-muted/40 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <MessageSquareReply className="size-3.5" aria-hidden />
                Phản hồi của chủ trọ
                {repliedAt !== null && repliedAt !== undefined ? (
                  <span className="font-normal text-muted-foreground">
                    · <DateTimeText value={repliedAt} mode="date" />
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                {landlordReply}
              </p>
            </div>
          ) : null}

          {actions !== undefined ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">{actions}</div>
          ) : null}
          {footer}
        </div>
      </div>
    </article>
  );
}
