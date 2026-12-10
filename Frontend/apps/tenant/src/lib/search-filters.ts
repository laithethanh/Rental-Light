import type { PublicSearchQuery } from "@repo/types";
import { publicSearchQuerySchema } from "@/lib/validation";

export const SEARCH_PATH = "/tim-phong";
export const SEARCH_PAGE_SIZE = 20;

export interface SearchFilters {
  q: string;
  provinceCode: string;
  districtCode: string;
  wardCode: string;
  minPrice: string;
  maxPrice: string;
  minArea: string;
  maxArea: string;
  amenities: number[];
}

export type SearchFilterErrors = Partial<
  Record<
    | "q"
    | "provinceCode"
    | "districtCode"
    | "wardCode"
    | "minPrice"
    | "maxPrice"
    | "minArea"
    | "maxArea"
    | "amenities",
    string
  >
>;

export interface RangePreset {
  label: string;
  min: string;
  max: string;
}

const MONEY_REGEX = /^\d+(\.\d{1,2})?$/;
const REGION_CODE_REGEX = /^\d{1,10}$/;

const QUERY_FIELDS = [
  "q",
  "provinceCode",
  "districtCode",
  "wardCode",
  "minPrice",
  "maxPrice",
  "minArea",
  "maxArea",
] as const;

export const PRICE_PRESETS: readonly RangePreset[] = [
  { label: "Dưới 2 triệu", min: "", max: "2000000" },
  { label: "2 – 3 triệu", min: "2000000", max: "3000000" },
  { label: "3 – 5 triệu", min: "3000000", max: "5000000" },
  { label: "5 – 7 triệu", min: "5000000", max: "7000000" },
  { label: "Trên 7 triệu", min: "7000000", max: "" },
];

export const AREA_PRESETS: readonly RangePreset[] = [
  { label: "Dưới 15 m²", min: "", max: "15" },
  { label: "15 – 25 m²", min: "15", max: "25" },
  { label: "25 – 40 m²", min: "25", max: "40" },
  { label: "Trên 40 m²", min: "40", max: "" },
];

const firstValue = (
  value: string | string[] | undefined,
): string | undefined => (Array.isArray(value) ? value[0] : value);

const normalizeMoney = (value: string | undefined): string => {
  const trimmed = value?.trim() ?? "";
  return MONEY_REGEX.test(trimmed) ? trimmed : "";
};

const normalizeRegionCode = (value: string | undefined): string => {
  const trimmed = value?.trim() ?? "";
  return REGION_CODE_REGEX.test(trimmed) ? trimmed : "";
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
    provinceCode: "",
    districtCode: "",
    wardCode: "",
    minPrice: "",
    maxPrice: "",
    minArea: "",
    maxArea: "",
    amenities: [],
  };
}

export function parseSearchFilters(
  params: Record<string, string | string[] | undefined>,
): SearchFilters {
  return {
    q: (firstValue(params.q) ?? "").trim().slice(0, 200),
    provinceCode: normalizeRegionCode(firstValue(params.provinceCode)),
    districtCode: normalizeRegionCode(firstValue(params.districtCode)),
    wardCode: normalizeRegionCode(firstValue(params.wardCode)),
    minPrice: normalizeMoney(firstValue(params.minPrice)),
    maxPrice: normalizeMoney(firstValue(params.maxPrice)),
    minArea: normalizeMoney(firstValue(params.minArea)),
    maxArea: normalizeMoney(firstValue(params.maxArea)),
    amenities: readAmenityIds(params.amenities),
  };
}

function toRecord(filters: SearchFilters): Record<string, unknown> {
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

  return record;
}

export function validateSearchFilters(
  filters: SearchFilters,
): SearchFilterErrors {
  const result = publicSearchQuerySchema.safeParse(toRecord(filters));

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

export function toApiQuery(filters: SearchFilters): PublicSearchQuery {
  const query: PublicSearchQuery = { limit: SEARCH_PAGE_SIZE };

  const q = filters.q.trim();

  if (q !== "" && q.length <= 200) {
    query.q = q;
  }

  if (REGION_CODE_REGEX.test(filters.provinceCode)) {
    query.provinceCode = filters.provinceCode;
  }

  if (REGION_CODE_REGEX.test(filters.districtCode)) {
    query.districtCode = filters.districtCode;
  }

  if (REGION_CODE_REGEX.test(filters.wardCode)) {
    query.wardCode = filters.wardCode;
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

  return query;
}

export function buildSearchPath(filters: SearchFilters): string {
  const query = toApiQuery(filters);
  const params = new URLSearchParams();

  if (query.q !== undefined) {
    params.set("q", query.q);
  }

  if (query.provinceCode !== undefined) {
    params.set("provinceCode", query.provinceCode);
  }

  if (query.districtCode !== undefined) {
    params.set("districtCode", query.districtCode);
  }

  if (query.wardCode !== undefined) {
    params.set("wardCode", query.wardCode);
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

  const search = params.toString();

  return search === "" ? SEARCH_PATH : `${SEARCH_PATH}?${search}`;
}

export function countActiveFilters(filters: SearchFilters): number {
  let count = filters.q.trim() === "" ? 0 : 1;

  if (filters.provinceCode !== "") {
    count += 1;
  }

  if (filters.districtCode !== "") {
    count += 1;
  }

  if (filters.wardCode !== "") {
    count += 1;
  }

  if (filters.minPrice !== "" || filters.maxPrice !== "") {
    count += 1;
  }

  if (filters.minArea !== "" || filters.maxArea !== "") {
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

export function searchQueryKey(filters: SearchFilters) {
  return ["public", "houses", toApiQuery(filters)] as const;
}
