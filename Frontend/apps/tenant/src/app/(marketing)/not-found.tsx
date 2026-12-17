import type { Metadata } from "next";
import { NotFoundContent } from "@/components/feedback/not-found-content";
import { Container } from "@/components/layout/container";

export const metadata: Metadata = {
  title: "Không tìm thấy trang | Rental Light",
  robots: { index: false, follow: false },
};

export default function MarketingNotFound() {
  return (
    <Container className="py-16 lg:py-24">
      <NotFoundContent />
    </Container>
  );
}
