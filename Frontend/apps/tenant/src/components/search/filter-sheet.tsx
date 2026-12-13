"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type { AmenityListItem, RegionCatalog } from "@repo/types";
import { FilterPanel } from "@/components/search/filter-panel";
import { Button } from "@/components/ui/button";
import {
  countPanelFilters,
  hasActiveFilters,
  type FilterMode,
  type SearchFilters,
} from "@/lib/search-filters";

interface FilterSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: SearchFilters;
  amenities: AmenityListItem[];
  regions: RegionCatalog;
  onChange: (filters: SearchFilters) => void;
  onClear: () => void;
  mode?: FilterMode;
}

export function FilterSheet({
  open,
  onOpenChange,
  filters,
  amenities,
  regions,
  onChange,
  onClear,
  mode = "houses",
}: FilterSheetProps) {
  const filterCount = countPanelFilters(filters);

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-sheet bg-surface-overlay backdrop-blur-sm transition-opacity duration-300 data-[starting-style]:opacity-0 data-[ending-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-sheet flex max-h-[88dvh] flex-col rounded-t-2xl border-t border-border bg-surface-raised shadow-pop outline-none transition-transform duration-300 ease-out-expo data-[starting-style]:translate-y-full data-[ending-style]:translate-y-full md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-full md:max-w-md md:translate-x-0 md:rounded-none md:border-l md:border-t-0 md:data-[starting-style]:translate-x-full md:data-[ending-style]:translate-x-full md:data-[starting-style]:translate-y-0 md:data-[ending-style]:translate-y-0">
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border p-4 sm:p-5">
            <div className="min-w-0">
              <Dialog.Title className="text-h3 font-bold">Bộ lọc</Dialog.Title>
              <Dialog.Description className="mt-0.5 text-sm text-muted-foreground">
                {filterCount > 0
                  ? `Đang áp dụng ${filterCount} tiêu chí.`
                  : "Chọn tiêu chí phù hợp với bạn."}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng bộ lọc"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-1 sm:px-5">
            <FilterPanel
              filters={filters}
              amenities={amenities}
              regions={regions}
              onChange={onChange}
              onClear={onClear}
              mode={mode}
              showFooter={false}
            />
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-4 pt-4 pb-6 sm:px-5 sm:pt-5 sm:pb-8">
            <p className="hidden text-xs text-muted-foreground sm:block">
              Áp dụng ngay khi thay đổi
            </p>
            <div className="flex flex-1 items-center gap-2 sm:flex-none">
              <Button
                type="button"
                variant="outline"
                onClick={onClear}
                disabled={!hasActiveFilters(filters)}
                className="h-11 flex-1 sm:flex-none"
              >
                Xoá lọc
              </Button>
              <Button
                type="button"
                onClick={() => onOpenChange(false)}
                className="h-11 flex-1 sm:flex-none"
              >
                Xong
              </Button>
            </div>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
