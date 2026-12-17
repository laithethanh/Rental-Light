import type { Metadata } from "next";
import { MaintenanceDetailPage } from "@/components/portal/maintenance/maintenance-detail-page";

export const metadata: Metadata = {
  title: "Chi tiết sự cố | Rental Light",
  description:
    "Theo dõi tiến độ, ảnh đính kèm và trao đổi về yêu cầu sự cố.",
};

export default async function MaintenanceDetailRoutePage({
  params,
}: PageProps<"/tai-khoan/su-co/[id]">) {
  const { id } = await params;

  return <MaintenanceDetailPage requestId={Number(id)} />;
}
