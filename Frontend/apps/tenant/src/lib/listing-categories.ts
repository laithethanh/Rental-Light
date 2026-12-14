import type { ListingCategory } from "@repo/types";

export interface ListingCategoryTheme {
  /** Thanh màu nhận diện loại tin (viền trên card, cột trái...). */
  accent: string;
  /** Nền + màu icon trong khung icon. */
  icon: string;
  /** Pill nhãn loại tin trên card. */
  badge: string;
  /** Viền card mặc định theo loại tin. */
  border: string;
  /** Viền card khi hover. */
  hoverBorder: string;
  /** Nền nhạt cho khối thông tin. */
  soft: string;
  /** Màu chữ nhấn theo loại tin. */
  text: string;
}

export interface ListingCategoryMeta {
  value: ListingCategory;
  label: string;
  short: string;
  description: string;
  theme: ListingCategoryTheme;
}

export const LISTING_CATEGORY_META: ListingCategoryMeta[] = [
  {
    value: "phong_tro",
    label: "Phòng trọ",
    short: "Phòng trọ",
    description: "Phòng trọ giá rẻ, phù hợp sinh viên và người đi làm.",
    theme: {
      accent: "bg-sky-500",
      icon: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
      badge: "bg-sky-600 text-white",
      border: "border-sky-200 dark:border-sky-800",
      hoverBorder: "hover:border-sky-400 dark:hover:border-sky-600",
      soft: "bg-sky-50 dark:bg-sky-950/40",
      text: "text-sky-700 dark:text-sky-300",
    },
  },
  {
    value: "o_ghep",
    label: "Ở ghép",
    short: "Ở ghép",
    description: "Tìm người ở ghép, chia sẻ chi phí thuê nhà.",
    theme: {
      accent: "bg-violet-500",
      icon: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300",
      badge: "bg-violet-600 text-white",
      border: "border-violet-200 dark:border-violet-800",
      hoverBorder: "hover:border-violet-400 dark:hover:border-violet-600",
      soft: "bg-violet-50 dark:bg-violet-950/40",
      text: "text-violet-700 dark:text-violet-300",
    },
  },
  {
    value: "nha_nguyen_can",
    label: "Nhà nguyên căn",
    short: "Nguyên căn",
    description: "Nhà nguyên căn cho gia đình hoặc nhóm bạn.",
    theme: {
      accent: "bg-emerald-500",
      icon: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
      badge: "bg-emerald-600 text-white",
      border: "border-emerald-200 dark:border-emerald-800",
      hoverBorder: "hover:border-emerald-400 dark:hover:border-emerald-600",
      soft: "bg-emerald-50 dark:bg-emerald-950/40",
      text: "text-emerald-700 dark:text-emerald-300",
    },
  },
  {
    value: "can_ho_chung_cu",
    label: "Căn hộ chung cư",
    short: "Chung cư",
    description: "Căn hộ chung cư tiện nghi, an ninh tốt.",
    theme: {
      accent: "bg-indigo-500",
      icon: "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300",
      badge: "bg-indigo-600 text-white",
      border: "border-indigo-200 dark:border-indigo-800",
      hoverBorder: "hover:border-indigo-400 dark:hover:border-indigo-600",
      soft: "bg-indigo-50 dark:bg-indigo-950/40",
      text: "text-indigo-700 dark:text-indigo-300",
    },
  },
  {
    value: "can_ho_mini",
    label: "Căn hộ mini",
    short: "Căn hộ mini",
    description: "Căn hộ mini gọn gàng, đầy đủ tiện ích.",
    theme: {
      accent: "bg-rose-500",
      icon: "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300",
      badge: "bg-rose-600 text-white",
      border: "border-rose-200 dark:border-rose-800",
      hoverBorder: "hover:border-rose-400 dark:hover:border-rose-600",
      soft: "bg-rose-50 dark:bg-rose-950/40",
      text: "text-rose-700 dark:text-rose-300",
    },
  },
  {
    value: "can_ho_dich_vu",
    label: "Căn hộ dịch vụ",
    short: "Dịch vụ",
    description: "Căn hộ dịch vụ có nội thất, dọn dẹp định kỳ.",
    theme: {
      accent: "bg-orange-500",
      icon: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
      badge: "bg-orange-600 text-white",
      border: "border-orange-200 dark:border-orange-800",
      hoverBorder: "hover:border-orange-400 dark:hover:border-orange-600",
      soft: "bg-orange-50 dark:bg-orange-950/40",
      text: "text-orange-700 dark:text-orange-300",
    },
  },
];

export const categoryLabel = (category: ListingCategory): string =>
  LISTING_CATEGORY_META.find((item) => item.value === category)?.label ??
  category;

export const categoryMeta = (
  category: ListingCategory,
): ListingCategoryMeta =>
  LISTING_CATEGORY_META.find((item) => item.value === category) ??
  LISTING_CATEGORY_META[0];

export const categoryTheme = (category: ListingCategory): ListingCategoryTheme =>
  categoryMeta(category).theme;
