import type { Metadata } from "next";
import { MaintenanceListPage } from "@/components/portal/maintenance/maintenance-list-page";

export const metadata: Metadata = {
  title: "Sự cố | Rental Light",
  description:
    "Báo hỏng hóc, sự cố trong phòng và theo dõi tiến độ xử lý của chủ nhà.",
};

export default function MaintenanceRoutePage() {
  return <MaintenanceListPage />;
}
