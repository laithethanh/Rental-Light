import type { Metadata } from "next";
import { NotFoundContent } from "@/components/feedback/not-found-content";

export const metadata: Metadata = {
  title: "Không tìm thấy trang | NhàTrọ",
  robots: { index: false, follow: false },
};

export default function PortalNotFound() {
  return <NotFoundContent />;
}
