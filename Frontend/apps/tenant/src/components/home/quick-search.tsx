"use client";

import type { AmenityListItem, RegionCatalog } from "@repo/types";
import { MapPin, Search, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FilterSheet } from "@/components/search/filter-sheet";
import {
  PRICE_PRESETS,
  buildSearchPath,
  countPanelFilters,
  createEmptyFilters,
  type SearchFilters,
} from "@/lib/search-filters";
import { cn } from "@/lib/utils";

interface QuickSearchProps {
  regions?: RegionCatalog;
  amenities?: AmenityListItem[];
  className?: string;
}

const priceLabel = (filters: SearchFilters): string => {
  const preset = PRICE_PRESETS.find(
    (item) => item.min === filters.minPrice && item.max === filters.maxPrice,
  );

  if (preset !== undefined) {
    return preset.label;
  }

  if (filters.minPrice !== "" || filters.maxPrice !== "") {
    return "Giá tuỳ chọn";
  }

  return "Mọi mức giá";
};

export function QuickSearch({
  regions = { provinces: [] },
  amenities = [],
  className,
}: QuickSearchProps) {
  const router = useRouter();
  const [filters, setFilters] = useState<SearchFilters>(() =>
    createEmptyFilters(),
  );
  const [open, setOpen] = useState(false);

  const activeCount = countPanelFilters(filters);
  const provinceLabel =
    filters.provinceName === "" ? "Toàn quốc" : filters.provinceName;

  const submit = () => {
    router.push(buildSearchPath(filters, "listings"));
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-2xl border border-border/80 bg-card p-2 shadow-pop sm:flex-row sm:items-center sm:gap-1",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label="Mở bộ lọc tìm phòng"
        className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
        <span className="min-w-0 truncate font-medium text-foreground">
          {provinceLabel}
        </span>
        <span
          className="h-6 w-px shrink-0 bg-border"
          aria-hidden
        />
        <span className="min-w-0 truncate text-muted-foreground">
          {priceLabel(filters)}
        </span>
        <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold text-primary">
          <SlidersHorizontal className="size-4" aria-hidden />
          Bộ lọc
          {activeCount > 0 && (
            <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
              {activeCount}
            </span>
          )}
        </span>
      </button>

      <button
        type="button"
        onClick={submit}
        className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card sm:w-auto"
      >
        <Search className="size-4" aria-hidden />
        Tìm phòng
      </button>

      <FilterSheet
        open={open}
        onOpenChange={setOpen}
        filters={filters}
        amenities={amenities}
        regions={regions}
        onChange={setFilters}
        onClear={() => setFilters(createEmptyFilters())}
        mode="listings"
      />
    </div>
  );
}
