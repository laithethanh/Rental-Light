"use client";

import { X } from "lucide-react";
import type { AmenityListItem } from "@repo/types";
import { formatArea, formatMoney } from "@/lib/format";
import type { SearchFilters } from "@/lib/search-filters";
import { cn } from "@/lib/utils";

interface Chip {
  key: string;
  label: string;
  onRemove: () => void;
}

interface ActiveFilterChipsProps {
  filters: SearchFilters;
  amenities: AmenityListItem[];
  onChange: (filters: SearchFilters) => void;
  className?: string;
}

export function ActiveFilterChips({
  filters,
  amenities,
  onChange,
  className,
}: ActiveFilterChipsProps) {
  const amenityById = new Map(amenities.map((item) => [item.id, item]));
  const chips: Chip[] = [];

  if (filters.q !== "") {
    chips.push({
      key: "q",
      label: `Từ khóa: “${filters.q}”`,
      onRemove: () => onChange({ ...filters, q: "" }),
    });
  }

  if (filters.provinceCode !== "") {
    chips.push({
      key: "province",
      label: `Tỉnh/TP: ${filters.provinceCode}`,
      onRemove: () => onChange({ ...filters, provinceCode: "" }),
    });
  }

  if (filters.districtCode !== "") {
    chips.push({
      key: "district",
      label: `Quận/Huyện: ${filters.districtCode}`,
      onRemove: () => onChange({ ...filters, districtCode: "" }),
    });
  }

  if (filters.wardCode !== "") {
    chips.push({
      key: "ward",
      label: `Phường/Xã: ${filters.wardCode}`,
      onRemove: () => onChange({ ...filters, wardCode: "" }),
    });
  }

  if (filters.minPrice !== "" || filters.maxPrice !== "") {
    const label =
      filters.minPrice !== "" && filters.maxPrice !== ""
        ? `${formatMoney(filters.minPrice)} – ${formatMoney(filters.maxPrice)}`
        : filters.minPrice !== ""
          ? `Từ ${formatMoney(filters.minPrice)}`
          : `Đến ${formatMoney(filters.maxPrice)}`;

    chips.push({
      key: "price",
      label: `Giá: ${label}`,
      onRemove: () => onChange({ ...filters, minPrice: "", maxPrice: "" }),
    });
  }

  if (filters.minArea !== "" || filters.maxArea !== "") {
    const label =
      filters.minArea !== "" && filters.maxArea !== ""
        ? `${formatArea(filters.minArea)} – ${formatArea(filters.maxArea)}`
        : filters.minArea !== ""
          ? `Từ ${formatArea(filters.minArea)}`
          : `Đến ${formatArea(filters.maxArea)}`;

    chips.push({
      key: "area",
      label: `Diện tích: ${label}`,
      onRemove: () => onChange({ ...filters, minArea: "", maxArea: "" }),
    });
  }

  for (const amenityId of filters.amenities) {
    const amenity = amenityById.get(amenityId);

    chips.push({
      key: `amenity-${amenityId}`,
      label: amenity?.name ?? `Tiện ích #${amenityId}`,
      onRemove: () =>
        onChange({
          ...filters,
          amenities: filters.amenities.filter((id) => id !== amenityId),
        }),
    });
  }

  if (chips.length === 0) {
    return null;
  }

  return (
    <div
      role="group"
      aria-label="Bộ lọc đang áp dụng"
      className={cn("flex flex-wrap items-center gap-2", className)}
    >
      <span className="text-xs font-medium text-muted-foreground">
        Đang lọc:
      </span>
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          aria-label={`Xoá bộ lọc ${chip.label}`}
          onClick={chip.onRemove}
          className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-secondary hover:text-secondary-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="truncate">{chip.label}</span>
          <X className="size-3.5 shrink-0" aria-hidden />
        </button>
      ))}
    </div>
  );
}
