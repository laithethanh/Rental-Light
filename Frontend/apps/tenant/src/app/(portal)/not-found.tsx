import type { Metadata } from "next";
import { NotFoundContent } from "@/components/feedback/not-found-content";

export const metadata: Metadata = {
  title: "Không tìm thấy trang | Rental Light",
  robots: { index: false, follow: false },
};

export default function PortalNotFound() {
  return <NotFoundContent />;
}
