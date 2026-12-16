import { categoryLabel } from "@repo/formatters";
import type { ListingCategory } from "@repo/types";
import { Button, TextField } from "@repo/ui";
import { Select } from "../ui/select";
import { Search, X } from "lucide-react";
import { LISTING_CATEGORIES, isListingCategoryValue } from "./listing-utils";

export interface ListingFiltersProps {
  search: string;
  category: ListingCategory | "";
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: ListingCategory | "") => void;
  onReset: () => void;
  hasFilters: boolean;
  disabled?: boolean;
}

export function ListingFilters({
  search,
  category,
  onSearchChange,
  onCategoryChange,
  onReset,
  hasFilters,
  disabled = false,
}: ListingFiltersProps) {
  return (
    <section
      aria-label="Bộ lọc tin đăng"
      className="surface-panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4"
    >
      <div className="min-w-0 flex-1">
        <TextField
          aria-label="Tìm kiếm tin đăng"
          placeholder="Tìm theo tiêu đề, địa chỉ..."
          leftIcon={<Search className="size-4" strokeWidth={1.8} aria-hidden />}
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          disabled={disabled}
        />
      </div>
      <div className="flex items-center gap-2">
        <Select
          aria-label="Lọc theo loại hình"
          className="w-full sm:w-52"
          value={category}
          onChange={(event) => {
            const next = event.target.value;
            onCategoryChange(isListingCategoryValue(next) ? next : "");
          }}
          disabled={disabled}
        >
          <option value="">Tất cả loại hình</option>
          {LISTING_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {categoryLabel(item)}
            </option>
          ))}
        </Select>
        {hasFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReset}
            disabled={disabled}
            leftIcon={<X className="size-3.5" strokeWidth={2} aria-hidden />}
          >
            Xóa lọc
          </Button>
        ) : null}
      </div>
    </section>
  );
}
