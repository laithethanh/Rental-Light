import type { Metadata } from "next";
import { FavoritesPage } from "@/components/portal/account/favorites-page";

export const metadata: Metadata = {
  title: "Tin đã lưu · Rental Light",
  description:
    "Danh sách tin đăng bạn đã lưu để so sánh và quay lại nhanh chóng.",
};

export default function FavoritesRoutePage() {
  return <FavoritesPage />;
}
