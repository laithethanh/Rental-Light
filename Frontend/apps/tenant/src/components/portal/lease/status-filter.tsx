"use client";

import { ListFilter } from "lucide-react";
import { Select } from "@/components/ui/select";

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
          className="pointer-events-none absolute left-2.5 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Select
          id={id}
          value={value}
          onValueChange={onChange}
          size="sm"
          options={options}
          className="pl-8"
        />
      </div>
    </div>
  );
}
