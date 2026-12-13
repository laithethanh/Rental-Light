"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import type { ReactNode } from "react";
import type { AmenityListItem, RegionCatalog } from "@repo/types";
import { ActiveFilterChips } from "@/components/search/active-filter-chips";
import { FilterPanel } from "@/components/search/filter-panel";
import { FilterSheet } from "@/components/search/filter-sheet";
import { SearchToolbar } from "@/components/search/search-toolbar";
import {
  buildSearchPath,
  countPanelFilters,
  createEmptyFilters,
  type SearchFilters,
} from "@/lib/search-filters";

interface ListingFilterExperienceProps {
  initialFilters: SearchFilters;
  amenities: AmenityListItem[];
  regions: RegionCatalog;
  children: ReactNode;
}

export function ListingFilterExperience({
  initialFilters,
  amenities,
  regions,
  children,
}: ListingFilterExperienceProps) {
  const router = useRouter();
  const [filters, setFilters] = useState(initialFilters);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [, startTransition] = useTransition();

  const serverKey = buildSearchPath(initialFilters, "listings");
  const serverKeyRef = useRef(serverKey);

  useEffect(() => {
    if (serverKeyRef.current !== serverKey) {
      serverKeyRef.current = serverKey;
      setFilters(initialFilters);
    }
  }, [initialFilters, serverKey]);

  const applyFilters = useCallback(
    (next: SearchFilters) => {
      if (
        buildSearchPath(next, "listings") === buildSearchPath(filters, "listings")
      ) {
        return;
      }

      setFilters(next);
      startTransition(() => {
        router.replace(buildSearchPath(next, "listings"), { scroll: false });
      });
    },
    [filters, router],
  );

  const commitQuery = useCallback(
    (query: string) => {
      applyFilters({ ...filters, q: query.slice(0, 200) });
    },
    [applyFilters, filters],
  );

  const clearFilters = useCallback(() => {
    applyFilters(createEmptyFilters());
  }, [applyFilters]);

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)] lg:gap-8">
        <aside aria-label="Bộ lọc tin đăng" className="hidden lg:block">
          <div className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card lg:sticky lg:top-20">
            <FilterPanel
              filters={filters}
              amenities={amenities}
              regions={regions}
              onChange={applyFilters}
              onClear={clearFilters}
              mode="listings"
            />
          </div>
        </aside>

        <div className="min-w-0">
          <SearchToolbar
            query={filters.q}
            onCommitQuery={commitQuery}
            filterCount={countPanelFilters(filters)}
            filtersOpen={sheetOpen}
            onOpenFilters={() => setSheetOpen(true)}
            ariaLabel="Tìm kiếm tin đăng cho thuê"
            placeholder="Tìm theo tiêu đề, địa chỉ..."
          />

          <ActiveFilterChips
            filters={filters}
            amenities={amenities}
            onChange={applyFilters}
            className="mt-3"
          />

          <h2 className="sr-only">Kết quả tin đăng</h2>
          <div className="mt-5">{children}</div>
        </div>
      </div>

      <FilterSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        filters={filters}
        amenities={amenities}
        regions={regions}
        onChange={applyFilters}
        onClear={clearFilters}
        mode="listings"
      />
    </>
  );
}
