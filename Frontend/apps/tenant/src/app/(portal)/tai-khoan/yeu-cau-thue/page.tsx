import type { Metadata } from "next";
import { RentalRequestsPage } from "@/components/portal/lease/rental-requests-page";

export const metadata: Metadata = {
  title: "Yêu cầu thuê phòng | Rental Light",
  description:
    "Theo dõi lịch xem phòng và các yêu cầu thuê bạn đã gửi tới chủ trọ.",
};

export default function RentalRequestsRoutePage() {
  return <RentalRequestsPage />;
}
