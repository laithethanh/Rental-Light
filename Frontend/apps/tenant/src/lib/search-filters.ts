import type {
  ListingCategory,
  ListingSearchQuery,
  PublicSearchQuery,
} from "@repo/types";
import { LISTING_CATEGORY_META } from "@/lib/listing-categories";
import {
  publicListingSearchQuerySchema,
  publicSearchQuerySchema,
} from "@/lib/validation";

export const SEARCH_PATH = "/tin-dang";
export const LISTINGS_PATH = "/tin-dang";
export const SEARCH_PAGE_SIZE = 20;
export const LISTINGS_PAGE_SIZE = 18;

export type FilterMode = "houses" | "listings";
export type SortValue = "newest" | "price_asc" | "price_desc" | "vip";
export type PropertyTypeValue = ListingCategory | "";

export interface SearchFilters {
  q: string;
  provinceName: string;
  wardName: string;
  minPrice: string;
  maxPrice: string;
  minArea: string;
  maxArea: string;
  amenities: number[];
  category: PropertyTypeValue;
  sort: SortValue;
}

export type SearchFilterErrors = Partial<
  Record<
    | "q"
    | "provinceName"
    | "wardName"
    | "minPrice"
    | "maxPrice"
    | "minArea"
    | "maxArea"
    | "amenities"
    | "category"
    | "sort",
    string
  >
>;

export interface RangePreset {
  label: string;
  min: string;
  max: string;
}

const MONEY_REGEX = /^\d+(\.\d{1,2})?$/;
const REGION_NAME_MAX_LENGTH = 100;

const QUERY_FIELDS = [
  "q",
  "provinceName",
  "wardName",
  "minPrice",
  "maxPrice",
  "minArea",
  "maxArea",
] as const;

export const CATEGORY_OPTIONS: ReadonlyArray<{
  value: ListingCategory;
  label: string;
}> = LISTING_CATEGORY_META.map((item) => ({
  value: item.value,
  label: item.label,
}));

export const HOUSE_SORT_OPTIONS: ReadonlyArray<{
  value: SortValue;
  label: string;
}> = [
  { value: "newest", label: "Mới nhất" },
  { value: "price_asc", label: "Giá thấp đến cao" },
  { value: "price_desc", label: "Giá cao đến thấp" },
];

export const LISTING_SORT_OPTIONS: ReadonlyArray<{
  value: SortValue;
  label: string;
}> = [
  { value: "newest", label: "Mới nhất" },
  { value: "vip", label: "Tin VIP trước" },
  { value: "price_asc", label: "Giá thấp đến cao" },
  { value: "price_desc", label: "Giá cao đến thấp" },
];

export function sortOptionsFor(
  mode: FilterMode,
): ReadonlyArray<{ value: SortValue; label: string }> {
  return mode === "listings" ? LISTING_SORT_OPTIONS : HOUSE_SORT_OPTIONS;
}

export function categoryLabel(value: PropertyTypeValue): string {
  if (value === "") return "";
  return (
    LISTING_CATEGORY_META.find((item) => item.value === value)?.label ?? value
  );
}

export const PRICE_PRESETS: readonly RangePreset[] = [
  { label: "Dưới 1 triệu", min: "", max: "1000000" },
  { label: "1 - 2 triệu", min: "1000000", max: "2000000" },
  { label: "2 - 3 triệu", min: "2000000", max: "3000000" },
  { label: "3 - 5 triệu", min: "3000000", max: "5000000" },
  { label: "5 - 7 triệu", min: "5000000", max: "7000000" },
  { label: "7 - 10 triệu", min: "7000000", max: "10000000" },
  { label: "10 - 15 triệu", min: "10000000", max: "15000000" },
  { label: "Trên 15 triệu", min: "15000000", max: "" },
];

export const AREA_PRESETS: readonly RangePreset[] = [
  { label: "Dưới 20m²", min: "", max: "20" },
  { label: "Từ 20m² - 30m²", min: "20", max: "30" },
  { label: "Từ 30m² - 50m²", min: "30", max: "50" },
  { label: "Từ 50m² - 70m²", min: "50", max: "70" },
  { label: "Từ 70m² - 90m²", min: "70", max: "90" },
  { label: "Trên 90m²", min: "90", max: "" },
];

const firstValue = (
  value: string | string[] | undefined,
): string | undefined => (Array.isArray(value) ? value[0] : value);

const normalizeMoney = (value: string | undefined): string => {
  const trimmed = value?.trim() ?? "";
  return MONEY_REGEX.test(trimmed) ? trimmed : "";
};

const normalizeRegionName = (value: string | undefined): string => {
  const trimmed = value?.trim() ?? "";
  return trimmed !== "" && trimmed.length <= REGION_NAME_MAX_LENGTH ? trimmed : "";
};

const isCategory = (value: string | undefined): value is ListingCategory =>
  LISTING_CATEGORY_META.some((item) => item.value === value);

const readCategory = (value: string | undefined): PropertyTypeValue =>
  isCategory(value) ? value : "";

const readSort = (value: string | undefined, mode: FilterMode): SortValue => {
  if (value === "price_asc" || value === "price_desc") return value;
  if (value === "vip") return mode === "listings" ? "vip" : "newest";
  return "newest";
};

const readAmenityIds = (value: string | string[] | undefined): number[] => {
  const raw = Array.isArray(value) ? value : value === undefined ? [] : [value];

  const ids = raw
    .flatMap((part) => part.split(","))
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((id) => Number.isInteger(id) && id > 0);

  return Array.from(new Set(ids))
    .sort((left, right) => left - right)
    .slice(0, 20);
};

export function createEmptyFilters(): SearchFilters {
  return {
    q: "",
    provinceName: "",
    wardName: "",
    minPrice: "",
    maxPrice: "",
    minArea: "",
    maxArea: "",
    amenities: [],
    category: "",
    sort: "newest",
  };
}

export function parseSearchFilters(
  params: Record<string, string | string[] | undefined>,
  mode: FilterMode = "houses",
): SearchFilters {
  const categoryKey = mode === "listings" ? "category" : "propertyType";

  return {
    q: (firstValue(params.q) ?? "").trim().slice(0, 200),
    provinceName: normalizeRegionName(firstValue(params.provinceName)),
    wardName: normalizeRegionName(firstValue(params.wardName)),
    minPrice: normalizeMoney(firstValue(params.minPrice)),
    maxPrice: normalizeMoney(firstValue(params.maxPrice)),
    minArea: normalizeMoney(firstValue(params.minArea)),
    maxArea: normalizeMoney(firstValue(params.maxArea)),
    amenities: readAmenityIds(params.amenities),
    category: readCategory(firstValue(params[categoryKey])),
    sort: readSort(firstValue(params.sort), mode),
  };
}

function toRecord(
  filters: SearchFilters,
  mode: FilterMode,
): Record<string, unknown> {
  const record: Record<string, unknown> = {};

  for (const field of QUERY_FIELDS) {
    const value = filters[field].trim();

    if (value !== "") {
      record[field] = value;
    }
  }

  if (filters.amenities.length > 0) {
    record.amenities = filters.amenities;
  }

  if (filters.category !== "") {
    record[mode === "listings" ? "category" : "propertyType"] = filters.category;
  }

  record.sort = filters.sort;

  return record;
}

export function validateSearchFilters(
  filters: SearchFilters,
  mode: FilterMode = "houses",
): SearchFilterErrors {
  const schema =
    mode === "listings" ? publicListingSearchQuerySchema : publicSearchQuerySchema;
  const result = schema.safeParse(toRecord(filters, mode));

  if (result.success) {
    return {};
  }

  const errors: SearchFilterErrors = {};

  for (const issue of result.error.issues) {
    const field = issue.path[0];

    if (typeof field === "string" && !(field in errors)) {
      errors[field as keyof SearchFilterErrors] = issue.message;
    }
  }

  return errors;
}

function pickRange(
  min: string,
  max: string,
): { min: string; max: string } {
  if (min !== "" && max !== "" && Number(min) > Number(max)) {
    return { min: "", max: "" };
  }

  return { min, max };
}

function applyCommonQuery(
  query: PublicSearchQuery | ListingSearchQuery,
  filters: SearchFilters,
): void {
  const q = filters.q.trim();

  if (q !== "" && q.length <= 200) {
    query.q = q;
  }

  if (filters.provinceName !== "" && filters.provinceName.length <= REGION_NAME_MAX_LENGTH) {
    query.provinceName = filters.provinceName;
  }

  if (filters.wardName !== "" && filters.wardName.length <= REGION_NAME_MAX_LENGTH) {
    query.wardName = filters.wardName;
  }

  const price = pickRange(
    normalizeMoney(filters.minPrice),
    normalizeMoney(filters.maxPrice),
  );

  if (price.min !== "") {
    query.minPrice = price.min;
  }

  if (price.max !== "") {
    query.maxPrice = price.max;
  }

  const area = pickRange(
    normalizeMoney(filters.minArea),
    normalizeMoney(filters.maxArea),
  );

  if (area.min !== "") {
    query.minArea = area.min;
  }

  if (area.max !== "") {
    query.maxArea = area.max;
  }

  if (filters.amenities.length > 0) {
    query.amenities = filters.amenities;
  }
}

export function toHouseApiQuery(
  filters: SearchFilters,
  page = 1,
): PublicSearchQuery {
  const query: PublicSearchQuery = {
    page: page > 0 ? page : 1,
    limit: SEARCH_PAGE_SIZE,
    sort: filters.sort === "vip" ? "newest" : filters.sort,
  };

  applyCommonQuery(query, filters);

  if (filters.category !== "") {
    query.propertyType = filters.category;
  }

  return query;
}

export function toListingApiQuery(
  filters: SearchFilters,
  page = 1,
): ListingSearchQuery {
  const query: ListingSearchQuery = {
    page: page > 0 ? page : 1,
    limit: LISTINGS_PAGE_SIZE,
    sort: filters.sort,
  };

  applyCommonQuery(query, filters);

  if (filters.category !== "") {
    query.category = filters.category;
  }

  return query;
}

export function buildSearchPath(
  filters: SearchFilters,
  mode: FilterMode = "houses",
): string {
  const houseMode = mode !== "listings";
  const base = houseMode ? SEARCH_PATH : LISTINGS_PATH;
  const query = houseMode
    ? toHouseApiQuery(filters)
    : toListingApiQuery(filters);
  const params = new URLSearchParams();

  if (query.q !== undefined) {
    params.set("q", query.q);
  }

  if (query.provinceName !== undefined) {
    params.set("provinceName", query.provinceName);
  }

  if (query.wardName !== undefined) {
    params.set("wardName", query.wardName);
  }

  if (query.minPrice !== undefined) {
    params.set("minPrice", query.minPrice);
  }

  if (query.maxPrice !== undefined) {
    params.set("maxPrice", query.maxPrice);
  }

  if (query.minArea !== undefined) {
    params.set("minArea", query.minArea);
  }

  if (query.maxArea !== undefined) {
    params.set("maxArea", query.maxArea);
  }

  if (query.amenities !== undefined) {
    params.set("amenities", query.amenities.join(","));
  }

  if (filters.category !== "") {
    params.set(houseMode ? "propertyType" : "category", filters.category);
  }

  if (filters.sort !== "newest") {
    params.set("sort", filters.sort);
  }

  const search = params.toString();

  return search === "" ? base : `${base}?${search}`;
}

export function countActiveFilters(filters: SearchFilters): number {
  let count = filters.q.trim() === "" ? 0 : 1;

  if (filters.provinceName !== "") {
    count += 1;
  }

  if (filters.wardName !== "") {
    count += 1;
  }

  if (filters.minPrice !== "" || filters.maxPrice !== "") {
    count += 1;
  }

  if (filters.minArea !== "" || filters.maxArea !== "") {
    count += 1;
  }

  if (filters.category !== "") {
    count += 1;
  }

  return count + filters.amenities.length;
}

export function hasActiveFilters(filters: SearchFilters): boolean {
  return countActiveFilters(filters) > 0;
}

export function countPanelFilters(filters: SearchFilters): number {
  return countActiveFilters(filters) - (filters.q.trim() === "" ? 0 : 1);
}

export function searchQueryKey(filters: SearchFilters, page = 1) {
  return ["public", "houses", toHouseApiQuery(filters, page)] as const;
}
