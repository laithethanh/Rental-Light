"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SearchToolbarProps {
  query: string;
  onCommitQuery: (query: string) => void;
  filterCount: number;
  filtersOpen: boolean;
  onOpenFilters: () => void;
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
}

export function SearchToolbar({
  query,
  onCommitQuery,
  filterCount,
  filtersOpen,
  onOpenFilters,
  ariaLabel = "Tìm kiếm nhà cho thuê",
  placeholder = "Tên nhà, đường, khu vực...",
  className,
}: SearchToolbarProps) {
  const [state, setState] = useState({ query, draft: query });

  if (state.query !== query) {
    setState({ query, draft: query });
  }

  const draft = state.query === query ? state.draft : query;
  const setDraft = (value: string) => {
    setState((current) => ({ ...current, draft: value }));
  };

  useEffect(() => {
    const trimmed = draft.trim();

    if (trimmed === query) {
      return;
    }

    const timer = setTimeout(() => onCommitQuery(trimmed), 300);

    return () => clearTimeout(timer);
  }, [draft, query, onCommitQuery]);

  return (
    <form
      role="search"
      aria-label={ariaLabel}
      onSubmit={(event) => {
        event.preventDefault();
        onCommitQuery(draft.trim());
      }}
      className={cn(
        "rounded-2xl border border-border/80 bg-card p-2 shadow-card",
        className,
      )}
    >
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex min-w-0 flex-1 items-center">
          <Search
            className="pointer-events-none absolute left-3 size-4 text-muted-foreground"
            aria-hidden
          />
          <label htmlFor="search-q" className="sr-only">
            Từ khóa tìm kiếm
          </label>
          <input
            id="search-q"
            type="search"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={200}
            autoComplete="off"
            placeholder={placeholder}
            className="h-11 w-full rounded-xl border border-transparent bg-transparent pl-9 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40"
          />
        </div>
        <Button type="submit" className="h-11 sm:w-24">
          Tìm
        </Button>
      </div>

      <Button
        type="button"
        variant="outline"
        onClick={onOpenFilters}
        aria-haspopup="dialog"
        aria-expanded={filtersOpen}
        className="mt-2 h-11 w-full gap-2 lg:hidden"
      >
        <SlidersHorizontal className="size-4" aria-hidden />
        Lọc{filterCount > 0 ? ` (${filterCount})` : ""}
      </Button>
    </form>
  );
}
