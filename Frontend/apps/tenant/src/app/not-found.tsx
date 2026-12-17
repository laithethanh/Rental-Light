import type { Metadata } from "next";
import { Suspense } from "react";
import { NotFoundContent } from "@/components/feedback/not-found-content";
import { Container } from "@/components/layout/container";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

export const metadata: Metadata = {
  title: "Không tìm thấy trang | Rental Light",
  description:
    "Trang bạn tìm không tồn tại hoặc đã được di chuyển. Quay về trang chủ hoặc tiếp tục tìm phòng.",
  robots: { index: false, follow: false },
};

export default function RootNotFound() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-toast"
      >
        Bỏ qua điều hướng
      </a>
      <Suspense
        fallback={
          <div
            aria-hidden
            className="h-16 border-b border-border/70 bg-surface/85 lg:h-[72px]"
          />
        }
      >
        <SiteHeader />
      </Suspense>
      <main id="main" className="flex-1">
        <Container className="py-16 lg:py-24">
          <NotFoundContent />
        </Container>
      </main>
      <SiteFooter />
    </div>
  );
}
