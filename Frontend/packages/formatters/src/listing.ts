import type {
  ListingCategory,
  ListingOrderType,
  ListingTier,
} from "@repo/types";

export const LISTING_CATEGORY_META: Array<{
  value: ListingCategory;
  label: string;
  short: string;
}> = [
  { value: "phong_tro", label: "Phòng trọ", short: "Phòng trọ" },
  { value: "o_ghep", label: "Ở ghép", short: "Ở ghép" },
  { value: "nha_nguyen_can", label: "Nhà nguyên căn", short: "Nguyên căn" },
  { value: "can_ho_chung_cu", label: "Căn hộ chung cư", short: "Chung cư" },
  { value: "can_ho_mini", label: "Căn hộ mini", short: "Căn hộ mini" },
  { value: "can_ho_dich_vu", label: "Căn hộ dịch vụ", short: "Dịch vụ" },
];

export const categoryLabel = (category: ListingCategory): string =>
  LISTING_CATEGORY_META.find((item) => item.value === category)?.label ??
  category;

export const listingCategoryLabel = (
  category: string | null | undefined,
): string =>
  category === null || category === undefined
    ? "Tất cả danh mục"
    : (LISTING_CATEGORY_META.find((item) => item.value === category)?.label ??
      category);

export const tierLabel = (tier: ListingTier): string =>
  tier === "vip" ? "VIP" : "Thường";

export const LISTING_ORDER_TYPE_LABELS: Record<ListingOrderType, string> = {
  new: "Đăng mới",
  renew: "Gia hạn",
  boost: "Đẩy tin",
};

export const listingOrderTypeLabel = (orderType: ListingOrderType): string =>
  LISTING_ORDER_TYPE_LABELS[orderType] ?? orderType;
