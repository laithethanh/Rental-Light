import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";

export function FinalCta() {
  return (
    <section aria-labelledby="home-cta-title" className="py-[var(--section-y)]">
      <Container>
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-primary to-[#1e40af] px-6 py-12 text-center sm:px-12 sm:py-16">
          <div
            aria-hidden
            className="home-grid pointer-events-none absolute inset-0 opacity-25 mix-blend-overlay"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-white/10 blur-2xl"
          />
          <h2
            id="home-cta-title"
            className="text-h1 font-extrabold text-white"
          >
            Sẵn sàng tìm tổ ấm mới?
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-white/85 sm:text-base">
            Khám phá những chỗ ở đang trống và bắt đầu hành trình thuê trọ nhẹ
            nhàng hơn.
          </p>
          <div className="mt-7 flex justify-center">
            <Button
              nativeButton={false}
              render={<Link href="/tim-phong" />}
              className="h-11 gap-2 bg-white px-6 text-sm font-semibold text-primary hover:bg-white/90"
            >
              Bắt đầu tìm phòng
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
