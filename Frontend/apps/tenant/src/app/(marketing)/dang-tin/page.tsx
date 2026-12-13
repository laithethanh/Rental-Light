import type { Metadata } from "next";
import { CreateListingScreen } from "@/components/marketplace/create-listing-screen";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  title: "Đăng tin cho thuê | NhaTro",
  description:
    "Đăng tin phòng trọ, ở ghép, nhà nguyên căn, căn hộ. Chọn gói tin thường hoặc VIP và thanh toán qua VNPay.",
  alternates: { canonical: `${SITE_URL}/dang-tin` },
  robots: { index: false, follow: true },
};

export default function CreateListingPage() {
  return <CreateListingScreen />;
}
