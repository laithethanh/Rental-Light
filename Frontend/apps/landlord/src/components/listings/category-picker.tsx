import { LISTING_CATEGORY_META } from "@repo/formatters";
import type { ListingCategory } from "@repo/types";
import { cn } from "../../lib/cn";
import { categoryIcon } from "./listing-utils";

export interface CategoryPickerProps {
  value: ListingCategory;
  onChange: (value: ListingCategory) => void;
  disabled?: boolean;
}

export function CategoryPicker({
  value,
  onChange,
  disabled = false,
}: CategoryPickerProps) {
  return (
    <div
      role="group"
      aria-label="Loại hình tin đăng"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3"
    >
      {LISTING_CATEGORY_META.map((meta) => {
        const Icon = categoryIcon(meta.value);
        const active = value === meta.value;

        return (
          <button
            key={meta.value}
            type="button"
            aria-pressed={active}
            disabled={disabled}
            onClick={() => onChange(meta.value)}
            className={cn(
              "group flex items-center gap-2.5 rounded-xl border p-3 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60 sm:flex-col sm:items-start sm:gap-2",
              active
                ? "border-primary bg-primary/5 shadow-sm"
                : "border-border bg-card hover:border-primary/40 hover:bg-muted/40",
            )}
          >
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-lg transition-colors",
                active
                  ? "bg-primary text-primary-foreground"
                  : "bg-muted text-muted-foreground group-hover:text-foreground",
              )}
            >
              <Icon className="size-5" strokeWidth={1.8} aria-hidden />
            </span>
            <span className="text-sm font-semibold leading-snug text-foreground">
              {meta.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
