import type { Metadata } from "next";
import { FavoritesPage } from "@/components/portal/account/favorites-page";

export const metadata: Metadata = {
  title: "Phòng đã lưu | Rental Light",
  description:
    "Danh sách phòng bạn đã lưu để so sánh và quay lại nhanh chóng.",
};

export default function FavoritesRoutePage() {
  return <FavoritesPage />;
}
