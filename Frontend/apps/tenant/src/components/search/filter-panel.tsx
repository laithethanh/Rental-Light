"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AmenityListItem, RegionCatalog } from "@repo/types";
import { getAmenityIcon } from "@/components/home/amenity-icon";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import {
  AREA_PRESETS,
  CATEGORY_OPTIONS,
  PRICE_PRESETS,
  buildSearchPath,
  createEmptyFilters,
  hasActiveFilters,
  sortOptionsFor,
  validateSearchFilters,
  type FilterMode,
  type RangePreset,
  type SearchFilters,
  type SortValue,
} from "@/lib/search-filters";
import { getCategoryIcon } from "@/lib/listing-category-icons";
import { cn } from "@/lib/utils";

interface FilterPanelProps {
  filters: SearchFilters;
  amenities: AmenityListItem[];
  regions: RegionCatalog;
  onChange: (filters: SearchFilters) => void;
  onClear: () => void;
  mode?: FilterMode;
  className?: string;
  showFooter?: boolean;
}

type Draft = Omit<SearchFilters, "q" | "amenities" | "category" | "sort">;
type DraftField = keyof Draft;

const DRAFT_FIELDS: DraftField[] = [
  "provinceName",
  "wardName",
  "minPrice",
  "maxPrice",
  "minArea",
  "maxArea",
];

const toDraft = (filters: SearchFilters): Draft => ({
  provinceName: filters.provinceName,
  wardName: filters.wardName,
  minPrice: filters.minPrice,
  maxPrice: filters.maxPrice,
  minArea: filters.minArea,
  maxArea: filters.maxArea,
});

const draftSyncKey = (filters: SearchFilters): string =>
  JSON.stringify(DRAFT_FIELDS.map((field) => filters[field]));

interface FilterInputProps {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  inputMode?: "numeric" | "decimal";
  error?: string;
  onChange: (value: string) => void;
  onCommit: () => void;
}

function FilterInput({
  id,
  label,
  value,
  placeholder,
  inputMode,
  error,
  onChange,
  onCommit,
}: FilterInputProps) {
  const errorId = `${id}-error`;

  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="text-xs font-medium text-muted-foreground"
      >
        {label}
      </label>
      <input
        id={id}
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onCommit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            onCommit();
          }
        }}
        aria-invalid={error !== undefined ? true : undefined}
        aria-describedby={error !== undefined ? errorId : undefined}
        className={cn(
          "mt-1.5 h-11 w-full rounded-lg border border-border bg-background px-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive",
        )}
      />
      {error !== undefined && (
        <p id={errorId} className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

interface FilterSelectProps {
  id: string;
  label: string;
  value: string;
  placeholder: string;
  disabled?: boolean;
  error?: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}

function FilterSelect({
  id,
  label,
  value,
  placeholder,
  disabled,
  error,
  options,
  onChange,
}: FilterSelectProps) {
  const errorId = `${id}-error`;

  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="text-xs font-medium text-muted-foreground"
      >
        {label}
      </label>
      <Select
        id={id}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        placeholder={placeholder}
        size="lg"
        aria-invalid={error !== undefined ? true : undefined}
        aria-describedby={error !== undefined ? errorId : undefined}
        className="mt-1.5 bg-background"
        options={[{ value: "", label: placeholder }, ...options]}
      />
      {error !== undefined && (
        <p id={errorId} className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function PresetButton({
  preset,
  active,
  onSelect,
}: {
  preset: RangePreset;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={cn(
        "min-h-10 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-primary/40 bg-secondary text-secondary-foreground"
          : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {preset.label}
    </button>
  );
}

export function FilterPanel({
  filters,
  amenities,
  regions,
  onChange,
  onClear,
  mode = "houses",
  className,
  showFooter = true,
}: FilterPanelProps) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(filters));
  const syncKey = draftSyncKey(filters);
  const syncRef = useRef(syncKey);

  useEffect(() => {
    if (syncRef.current !== syncKey) {
      syncRef.current = syncKey;
      setDraft(toDraft(filters));
    }
  }, [filters, syncKey]);

  const draftFilters: SearchFilters = {
    q: filters.q,
    ...draft,
    amenities: filters.amenities,
    category: filters.category,
    sort: filters.sort,
  };
  const errors = validateSearchFilters(draftFilters, mode);

  const updateField = (field: DraftField, rawValue: string) => {
    const value = rawValue.replace(/[^\d.]/g, "");
    setDraft((current) => ({ ...current, [field]: value }));
  };

  const commitDraft = (nextDraft: Draft = draft) => {
    const next: SearchFilters = {
      q: filters.q,
      ...nextDraft,
      amenities: filters.amenities,
      category: filters.category,
      sort: filters.sort,
    };

    if (Object.keys(validateSearchFilters(next, mode)).length > 0) {
      return;
    }

    if (buildSearchPath(next, mode) === buildSearchPath(filters, mode)) {
      return;
    }

    onChange(next);
  };

  const selectProvince = (provinceName: string) => {
    const nextDraft: Draft = { ...draft, provinceName, wardName: "" };
    setDraft(nextDraft);
    commitDraft(nextDraft);
  };

  const selectWard = (wardName: string) => {
    const nextDraft: Draft = { ...draft, wardName };
    setDraft(nextDraft);
    commitDraft(nextDraft);
  };

  const selectedProvince =
    regions.provinces.find((province) => province.name === draft.provinceName) ??
    null;
  const wardOptions =
    selectedProvince?.wards.map((ward) => ({
      value: ward.name,
      label: ward.name,
    })) ?? [];

  const toggleAmenity = (id: number, checked: boolean) => {
    const nextAmenities = checked
      ? [...filters.amenities, id].sort((left, right) => left - right)
      : filters.amenities.filter((amenityId) => amenityId !== id);

    onChange({ ...filters, amenities: nextAmenities });
  };

  const applyPricePreset = (preset: RangePreset) => {
    const active =
      filters.minPrice === preset.min && filters.maxPrice === preset.max;

    const nextMin = active ? "" : preset.min;
    const nextMax = active ? "" : preset.max;

    setDraft((current) => ({
      ...current,
      minPrice: nextMin,
      maxPrice: nextMax,
    }));
    onChange({ ...filters, minPrice: nextMin, maxPrice: nextMax });
  };

  const applyAreaPreset = (preset: RangePreset) => {
    const active =
      filters.minArea === preset.min && filters.maxArea === preset.max;

    const nextMin = active ? "" : preset.min;
    const nextMax = active ? "" : preset.max;

    setDraft((current) => ({
      ...current,
      minArea: nextMin,
      maxArea: nextMax,
    }));
    onChange({ ...filters, minArea: nextMin, maxArea: nextMax });
  };

  const handleClear = () => {
    setDraft(toDraft(createEmptyFilters()));
    onClear();
  };

  return (
    <div className={cn("w-full", className)}>
      <fieldset className="border-t border-border py-5 first:border-t-0 first:pt-0">
        <legend className="text-sm font-semibold text-foreground">
          Địa bàn
        </legend>
        <p className="mt-1 text-xs text-muted-foreground">
          Chọn tỉnh / thành phố rồi chọn phường / xã.
        </p>
        <div className="mt-3 grid gap-2">
          <FilterSelect
            id="filter-province"
            label="Tỉnh / thành phố"
            value={draft.provinceName}
            placeholder={
              regions.provinces.length === 0
                ? "Chưa tải được danh mục địa bàn"
                : "Chọn tỉnh / thành phố"
            }
            disabled={regions.provinces.length === 0}
            error={errors.provinceName}
            options={regions.provinces.map((province) => ({
              value: province.name,
              label: province.name,
            }))}
            onChange={selectProvince}
          />
          <FilterSelect
            id="filter-ward"
            label="Phường / xã"
            value={draft.wardName}
            placeholder={
              draft.provinceName === ""
                ? "Chọn tỉnh / thành phố trước"
                : "Chọn phường / xã"
            }
            disabled={draft.provinceName === ""}
            error={errors.wardName}
            options={wardOptions}
            onChange={selectWard}
          />
        </div>
      </fieldset>

      <fieldset className="border-t border-border py-5">
        <legend className="text-sm font-semibold text-foreground">
          Khoảng giá
        </legend>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <FilterInput
            id="filter-min-price"
            label="Từ (₫)"
            value={draft.minPrice}
            placeholder="VD: 2000000"
            inputMode="decimal"
            error={errors.minPrice}
            onChange={(value) => updateField("minPrice", value)}
            onCommit={() => commitDraft()}
          />
          <FilterInput
            id="filter-max-price"
            label="Đến (₫)"
            value={draft.maxPrice}
            placeholder="VD: 5000000"
            inputMode="decimal"
            error={errors.maxPrice}
            onChange={(value) => updateField("maxPrice", value)}
            onCommit={() => commitDraft()}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {PRICE_PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              preset={preset}
              active={
                filters.minPrice === preset.min &&
                filters.maxPrice === preset.max
              }
              onSelect={() => applyPricePreset(preset)}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="border-t border-border py-5">
        <legend className="text-sm font-semibold text-foreground">
          Diện tích
        </legend>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <FilterInput
            id="filter-min-area"
            label="Từ (m²)"
            value={draft.minArea}
            placeholder="VD: 15"
            inputMode="decimal"
            error={errors.minArea}
            onChange={(value) => updateField("minArea", value)}
            onCommit={() => commitDraft()}
          />
          <FilterInput
            id="filter-max-area"
            label="Đến (m²)"
            value={draft.maxArea}
            placeholder="VD: 40"
            inputMode="decimal"
            error={errors.maxArea}
            onChange={(value) => updateField("maxArea", value)}
            onCommit={() => commitDraft()}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {AREA_PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              preset={preset}
              active={
                filters.minArea === preset.min &&
                filters.maxArea === preset.max
              }
              onSelect={() => applyAreaPreset(preset)}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="border-t border-border py-5">
        <legend className="text-sm font-semibold text-foreground">
          {mode === "listings" ? "Loại hình" : "Loại phòng"}
        </legend>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {CATEGORY_OPTIONS.map((option) => {
            const active = filters.category === option.value;
            const Icon = getCategoryIcon(option.value);

            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onChange({
                    ...filters,
                    category: active ? "" : option.value,
                  })
                }
                className={cn(
                  "inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary/40 bg-secondary text-secondary-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-3.5 shrink-0" aria-hidden />
                {option.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="border-t border-border py-5">
        <legend className="text-sm font-semibold text-foreground">
          Sắp xếp
        </legend>
        <Select
          id="filter-sort"
          value={filters.sort}
          onValueChange={(value) =>
            onChange({ ...filters, sort: value as SortValue })
          }
          size="lg"
          className="mt-3 bg-background"
          options={sortOptionsFor(mode).map((option) => ({
            value: option.value,
            label: option.label,
          }))}
        />
      </fieldset>

      <fieldset className="border-t border-border py-5">
        <legend className="text-sm font-semibold text-foreground">
          Tiện ích
        </legend>
        {amenities.length === 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Chưa tải được danh sách tiện ích.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {amenities.map((amenity) => {
              const Icon = getAmenityIcon(amenity);
              const checked = filters.amenities.includes(amenity.id);

              return (
                <button
                  key={amenity.id}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleAmenity(amenity.id, !checked)}
                  className={cn(
                    "inline-flex min-h-10 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    checked
                      ? "border-primary/40 bg-secondary text-secondary-foreground"
                      : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  <Icon className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">{amenity.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </fieldset>

      {showFooter && (
        <div className="flex items-center justify-between gap-2 border-t border-border pt-5">
          <p className="text-xs text-muted-foreground">
            Áp dụng ngay khi thay đổi
          </p>
          <Button
            type="button"
            variant="ghost"
            onClick={handleClear}
            disabled={!hasActiveFilters(filters)}
            className="h-10 gap-1.5 px-2.5 text-xs"
          >
            <RotateCcw className="size-3.5" aria-hidden />
            Xoá lọc
          </Button>
        </div>
      )}
    </div>
  );
}
