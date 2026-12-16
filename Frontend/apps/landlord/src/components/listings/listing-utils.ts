import type { AdminListingDetail } from "@repo/api-client";
import { getStatusMeta } from "@repo/formatters";
import type { ListingCategory, ListingStatus } from "@repo/types";
import {
  Building,
  Building2,
  DoorOpen,
  Home,
  LayoutGrid,
  Users,
  type LucideIcon,
} from "lucide-react";

export const LISTING_STATUSES: readonly ListingStatus[] = [
  "draft",
  "pending_payment",
  "pending_review",
  "published",
  "rejected",
  "expired",
  "hidden",
  "canceled",
];

export const LISTING_STATUS_OPTIONS = LISTING_STATUSES.map((status) => ({
  value: status,
  label: getStatusMeta("listing", status).label,
}));

export const LISTING_CATEGORIES: readonly ListingCategory[] = [
  "phong_tro",
  "o_ghep",
  "nha_nguyen_can",
  "can_ho_chung_cu",
  "can_ho_mini",
  "can_ho_dich_vu",
];

const CATEGORY_ICONS: Record<ListingCategory, LucideIcon> = {
  phong_tro: Home,
  o_ghep: Users,
  nha_nguyen_can: Building2,
  can_ho_chung_cu: Building,
  can_ho_mini: LayoutGrid,
  can_ho_dich_vu: DoorOpen,
};

export const categoryIcon = (category: ListingCategory): LucideIcon =>
  CATEGORY_ICONS[category];

export const isListingStatus = (value: string | null): value is ListingStatus =>
  value !== null && (LISTING_STATUSES as readonly string[]).includes(value);

export const isListingCategory = (
  value: string | null,
): value is ListingCategory =>
  value !== null &&
  (LISTING_CATEGORIES as readonly string[]).includes(value);

export const isListingCategoryValue = (
  value: string,
): value is ListingCategory =>
  (LISTING_CATEGORIES as readonly string[]).includes(value);

export const listingStatusLabel = (status: ListingStatus): string =>
  getStatusMeta("listing", status).label;

const ACTIVE_LIKE_STATUSES: readonly ListingStatus[] = [
  "draft",
  "rejected",
  "expired",
  "hidden",
];

export const isEditableListingStatus = (status: ListingStatus): boolean =>
  ACTIVE_LIKE_STATUSES.includes(status);

export const hasSuccessfulOrder = (detail: AdminListingDetail): boolean =>
  detail.orders.some((order) => order.status === "success");

export const isListingDeletedVisible = (status: ListingStatus): boolean =>
  status !== "canceled";

export const moneyInputValue = (value: string | null | undefined): string => {
  if (value === null || value === undefined) return "";
  return value
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
};

export const LISTING_IMAGE_MAX = 12;
export const LISTING_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

const TENANT_BASE_URL = (import.meta.env.VITE_TENANT_URL ?? "http://localhost:3000").replace(
  /\/$/,
  "",
);

export const listingPublicUrl = (slug: string): string =>
  `${TENANT_BASE_URL}/tin/${slug}`;
