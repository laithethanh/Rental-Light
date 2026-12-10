import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

interface RatingProps {
  value: number;
  max?: number;
  showValue?: boolean;
  className?: string;
}

export function Rating({
  value,
  max = 5,
  showValue = true,
  className,
}: RatingProps) {
  const clamped = Math.min(Math.max(value, 0), max);
  const filledCount = Math.round(clamped);

  return (
    <span
      role="img"
      aria-label={`Đánh giá ${clamped.toFixed(1)} trên ${max}`}
      className={cn("inline-flex items-center gap-1.5", className)}
    >
      <span className="flex items-center gap-0.5" aria-hidden>
        {Array.from({ length: max }, (_, index) => (
          <Star
            key={index}
            className={cn(
              "size-4",
              index < filledCount
                ? "fill-[var(--accent-price)] text-[var(--accent-price)]"
                : "text-border",
            )}
          />
        ))}
      </span>
      {showValue && (
        <span className="text-sm font-semibold tabular-nums text-foreground">
          {clamped.toFixed(1)}
        </span>
      )}
    </span>
  );
}
