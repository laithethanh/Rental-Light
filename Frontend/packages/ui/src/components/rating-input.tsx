import { Star } from "lucide-react";
import { cn } from "../lib/cn";

export interface RatingInputProps {
  value: number;
  onChange: (value: number) => void;
  max?: number;
  disabled?: boolean;
  className?: string;
}

export function RatingInput({
  value,
  onChange,
  max = 5,
  disabled = false,
  className,
}: RatingInputProps) {
  const safeMax = Math.max(1, Math.floor(max));

  return (
    <div
      role="radiogroup"
      aria-label="Chọn số sao đánh giá"
      className={cn("inline-flex items-center gap-1", className)}
    >
      {Array.from({ length: safeMax }).map((_, index) => {
        const starValue = index + 1;
        const active = starValue <= value;

        return (
          <button
            key={starValue}
            type="button"
            role="radio"
            aria-checked={value === starValue}
            aria-label={`${starValue} sao`}
            disabled={disabled}
            onClick={() => onChange(starValue)}
            className="rounded-md p-0.5 outline-none transition-transform focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 enabled:hover:scale-110"
          >
            <Star
              aria-hidden
              strokeWidth={1.8}
              className={cn(
                "size-6",
                active
                  ? "fill-amber-400 text-amber-400"
                  : "fill-transparent text-muted-foreground/40",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}
