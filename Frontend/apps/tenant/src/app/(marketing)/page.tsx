import { ArrowRight, Megaphone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AmenitiesSkeleton, PopularAmenities } from "@/components/home/amenities";
import { FinalCta } from "@/components/home/final-cta";
import { HomeHero } from "@/components/home/hero";
import {
  LatestListingsGrid,
  LatestListingsSkeleton,
} from "@/components/home/latest-listings";
import { HowItWorks } from "@/components/home/how-it-works";
import { ValueProps } from "@/components/home/value-props";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { HERO_MAIN_IMAGE } from "@/lib/home-images";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

const TITLE = "Rental Light — Thuê nhà nhẹ nhàng";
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
    siteName: "Rental Light",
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
  name: "Rental Light",
  url: SITE_URL,
  inLanguage: "vi-VN",
  potentialAction: {
    "@type": "SearchAction",
    target: `${SITE_URL}/tin-dang?q={search_term_string}`,
    "query-input": "required name=search_term_string",
  },
};

type HomePageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const readVipPage = (
  params: Record<string, string | string[] | undefined>,
): number => {
  const raw = params.vipPage;
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 1;
};

export default async function HomePage({ searchParams }: HomePageProps) {
  const vipPage = readVipPage(await searchParams);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <HomeHero />

      <section
        aria-labelledby="home-listings-title"
        className="border-y border-border bg-secondary/40 py-[var(--section-y)]"
      >
        <Container>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-amber-600">
                <Megaphone className="size-4" aria-hidden />
                Tin đăng từ người dùng
              </p>
              <h2
                id="home-listings-title"
                className="mt-2 text-h1 font-extrabold text-foreground"
              >
                Tin cho thuê nổi bật
              </h2>
              <p className="mt-3 text-body text-muted-foreground">
                Tin VIP còn hiệu lực từ người đăng, ưu tiên tin còn nhiều ngày
                gia hạn lên trước. Xem chi tiết và liên hệ trực tiếp người cho
                thuê.
              </p>
            </div>
            <Button
              variant="ghost"
              nativeButton={false}
              render={<Link href="/tin-dang" />}
              className="gap-1.5 text-amber-600 hover:text-amber-700"
            >
              Xem tất cả tin đăng
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>

          <div className="mt-8">
            <Suspense key={vipPage} fallback={<LatestListingsSkeleton />}>
              <LatestListingsGrid page={vipPage} />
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
