import type { Metadata } from "next";
import { ReviewsPage } from "@/components/portal/reviews/reviews-page";

export const metadata: Metadata = {
  title: "Đánh giá của tôi | Rental Light",
  description: "Xem và chỉnh sửa các đánh giá bạn đã gửi cho chỗ ở.",
};

export default function ReviewsRoutePage() {
  return <ReviewsPage />;
}
