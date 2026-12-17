import type { Metadata } from "next";
import { MaintenanceCreatePage } from "@/components/portal/maintenance/maintenance-create-page";

export const metadata: Metadata = {
  title: "Báo sự cố | Rental Light",
  description:
    "Gửi yêu cầu sự cố kèm ảnh để chủ nhà xử lý nhanh chóng.",
};

export default function MaintenanceCreateRoutePage() {
  return <MaintenanceCreatePage />;
}
