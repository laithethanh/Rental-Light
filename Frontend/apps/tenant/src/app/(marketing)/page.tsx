import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AmenitiesSkeleton, PopularAmenities } from "@/components/home/amenities";
import { FinalCta } from "@/components/home/final-cta";
import { HomeHero } from "@/components/home/hero";
import {
  LatestHousesGrid,
  LatestHousesSkeleton,
} from "@/components/home/latest-houses";
import { HowItWorks } from "@/components/home/how-it-works";
import { ValueProps } from "@/components/home/value-props";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { HERO_MAIN_IMAGE } from "@/lib/home-images";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

const TITLE = "NhàTrọ — Thuê trọ nhẹ nhàng";
const DESCRIPTION =
  "Tìm phòng trọ, căn hộ cho thuê phù hợp: lọc theo khu vực và giá, đặt lịch xem, đặt cọc minh bạch và quản lý hợp đồng ngay trên điện thoại.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    type: "website",
    locale: "vi_VN",
    siteName: "NhàTrọ",
    images: [{ url: HERO_MAIN_IMAGE, width: 1200, height: 800 }],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: [HERO_MAIN_IMAGE],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "NhàTrọ",
  url: SITE_URL,
  inLanguage: "vi-VN",
  potentialAction: {
    "@type": "SearchAction",
    target: `${SITE_URL}/tim-phong?q={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <HomeHero />

      <section
        aria-labelledby="home-latest-title"
        className="py-[var(--section-y)]"
      >
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2
                id="home-latest-title"
                className="text-h1 font-extrabold text-foreground"
              >
                Chỗ ở mới nhất
              </h2>
              <p className="mt-3 text-body text-muted-foreground">
                Những tin đăng vừa được cập nhật, sẵn sàng để bạn xem.
              </p>
            </div>
            <Button
              variant="ghost"
              nativeButton={false}
              render={<Link href="/tim-phong" />}
              className="gap-1.5 text-primary hover:text-primary"
            >
              Xem tất cả phòng
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>

          <div className="mt-8">
            <Suspense fallback={<LatestHousesSkeleton />}>
              <LatestHousesGrid />
            </Suspense>
          </div>
        </Container>
      </section>

      <ValueProps />
      <HowItWorks />

      <Suspense fallback={<AmenitiesSkeleton />}>
        <PopularAmenities />
      </Suspense>

      <FinalCta />
    </>
  );
}
