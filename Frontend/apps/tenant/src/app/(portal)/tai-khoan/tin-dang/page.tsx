import type { Metadata } from "next";
import { MyListingsPage } from "@/components/portal/listing/my-listings-page";

export const metadata: Metadata = {
  title: "Tin của tôi · Rental Light",
  description: "Quản lý các tin đăng cho thuê bạn đã tạo.",
};

export default function MyListingsRoute() {
  return <MyListingsPage />;
}
