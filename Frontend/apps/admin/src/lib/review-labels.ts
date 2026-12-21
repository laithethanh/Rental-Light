import { formatStatusLabel } from "@repo/formatters";
import type { AdminReview } from "@repo/types";

export type ReviewStatus = AdminReview["status"];
export type ReviewTab = "all" | ReviewStatus;

export const DEFAULT_REVIEW_TAB: ReviewTab = "all";
export const REVIEW_PAGE_SIZE = 20;
export const REVIEW_SEARCH_MAX_LENGTH = 100;

export const REVIEW_STATUS_VALUES: readonly ReviewStatus[] = [
  "visible",
  "hidden",
];

export const REVIEW_RATING_VALUES = [5, 4, 3, 2, 1] as const;

export const REVIEW_RATING_OPTIONS = REVIEW_RATING_VALUES.map((value) => ({
  value: String(value),
  label: `${value} sao`,
}));

export const REVIEW_TABS: ReadonlyArray<{ value: ReviewTab; label: string }> = [
  { value: "all", label: "Tất cả" },
  ...REVIEW_STATUS_VALUES.map((status) => ({
    value: status,
    label: formatStatusLabel("review", status),
  })),
];

export const REVIEW_EMPTY_COPY: Record<
  ReviewTab,
  { title: string; description: string }
> = {
  all: {
    title: "Chưa có đánh giá",
    description: "Đánh giá của người thuê đối với nhà sẽ xuất hiện ở đây.",
  },
  visible: {
    title: "Không có đánh giá hiển thị",
    description: "Chưa có đánh giá nào đang hiển thị công khai.",
  },
  hidden: {
    title: "Không có đánh giá đang ẩn",
    description: "Chưa có đánh giá nào bị ẩn khỏi trang công khai.",
  },
};

export const REVIEW_NO_MATCH_COPY = {
  title: "Không tìm thấy đánh giá phù hợp",
  description: "Không có đánh giá nào khớp với từ khóa và bộ lọc hiện tại.",
} as const;

const isReviewStatus = (value: string): value is ReviewStatus =>
  (REVIEW_STATUS_VALUES as readonly string[]).includes(value);

export const parseReviewTab = (value: string | null): ReviewTab => {
  if (value === "all") return "all";

  return value !== null && isReviewStatus(value)
    ? value
    : DEFAULT_REVIEW_TAB;
};

export const parseReviewRating = (value: string | null): number | undefined => {
  if (value === null || !/^[1-5]$/.test(value)) return undefined;

  return Number(value);
};
