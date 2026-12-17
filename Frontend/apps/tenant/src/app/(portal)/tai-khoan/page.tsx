import type { Metadata } from "next";
import { OverviewPage } from "@/components/portal/overview/overview-page";

export const metadata: Metadata = {
  title: "Tổng quan | Rental Light",
  description:
    "Tóm tắt nhanh nơi ở, hóa đơn, sự cố và thông báo trong tài khoản người thuê.",
};

export default function PortalOverviewPage() {
  return <OverviewPage />;
}
