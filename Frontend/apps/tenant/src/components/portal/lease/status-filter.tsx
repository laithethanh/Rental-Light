"use client";

import { ListFilter } from "lucide-react";

interface StatusFilterOption {
  value: string;
  label: string;
}

interface StatusFilterProps {
  id: string;
  label: string;
  value: string;
  options: StatusFilterOption[];
  onChange: (value: string) => void;
}

export function StatusFilter({
  id,
  label,
  value,
  options,
  onChange,
}: StatusFilterProps) {
  return (
    <div className="flex items-center gap-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="relative">
        <ListFilter
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <select
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 appearance-none rounded-lg border border-border bg-surface-raised pl-8 pr-8 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
