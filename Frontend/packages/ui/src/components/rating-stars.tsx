import { Star } from "lucide-react";
import { cn } from "../lib/cn";

export interface RatingStarsProps {
  value: number;
  max?: number;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const STAR_SIZE_CLASS = {
  sm: "size-3.5",
  md: "size-4",
  lg: "size-5",
} as const;

export function RatingStars({
  value,
  max = 5,
  size = "md",
  className,
}: RatingStarsProps) {
  const safeMax = Math.max(1, Math.floor(max));
  const clamped = Math.min(safeMax, Math.max(0, value));
  const filled = Math.round(clamped);

  return (
    <span
      role="img"
      aria-label={`Đánh giá ${clamped} trên ${safeMax} sao`}
      className={cn("inline-flex items-center gap-0.5", className)}
    >
      {Array.from({ length: safeMax }).map((_, index) => (
        <Star
          key={index}
          aria-hidden
          strokeWidth={1.8}
          className={cn(
            STAR_SIZE_CLASS[size],
            index < filled
              ? "fill-amber-400 text-amber-400"
              : "fill-transparent text-muted-foreground/40",
          )}
        />
      ))}
    </span>
  );
}
