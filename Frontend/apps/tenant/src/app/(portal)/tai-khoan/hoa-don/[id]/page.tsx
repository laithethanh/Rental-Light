import type { Metadata } from "next";
import { BillDetailPage } from "@/components/portal/billing/bill-detail-page";

export const metadata: Metadata = {
  title: "Chi tiết hóa đơn | Rental Light",
  description:
    "Chi tiết tiền phòng, dịch vụ, chỉ số điện nước và thanh toán của hóa đơn.",
};

export default async function BillDetailRoutePage({
  params,
}: PageProps<"/tai-khoan/hoa-don/[id]">) {
  const { id } = await params;

  return <BillDetailPage billId={Number(id)} />;
}
