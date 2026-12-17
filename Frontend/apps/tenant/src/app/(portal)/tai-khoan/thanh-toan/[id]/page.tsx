import type { Metadata } from "next";
import { PaymentDetailPage } from "@/components/portal/billing/payment-detail-page";

export const metadata: Metadata = {
  title: "Chi tiết thanh toán | Rental Light",
  description:
    "Theo dõi trạng thái giao dịch thanh toán và xem biên nhận của bạn.",
};

export default async function PaymentDetailRoutePage({
  params,
}: PageProps<"/tai-khoan/thanh-toan/[id]">) {
  const { id } = await params;

  return <PaymentDetailPage paymentId={Number(id)} />;
}
