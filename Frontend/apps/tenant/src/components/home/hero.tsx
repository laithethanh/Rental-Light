import { BadgeCheck, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Container } from "@/components/layout/container";
import { QuickSearch } from "@/components/home/quick-search";
import { HERO_MAIN_IMAGE, HERO_SIDE_IMAGE } from "@/lib/home-images";
import { getAmenities, getRegions } from "@/lib/public-data";

export async function HomeHero() {
  const [regions, amenities] = await Promise.all([
    getRegions(),
    getAmenities(),
  ]);
  const regionCatalog = regions.ok ? regions.data : { provinces: [] };
  const amenityList = amenities.ok ? amenities.data : [];

  return (
    <section
      aria-labelledby="home-hero-title"
      className="relative isolate overflow-hidden border-b border-border/60"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 hidden lg:block"
      >
        <div className="absolute inset-0 bg-gradient-to-b from-secondary/70 via-background to-background" />
        <div className="home-grid absolute inset-0 opacity-80" />
        <div className="absolute -left-24 top-[-12%] size-[420px] rounded-full bg-primary/15 blur-3xl dark:bg-primary/20" />
        <div className="absolute -right-16 top-1/3 size-[340px] rounded-full bg-status-yellow-bg/60 blur-3xl" />
      </div>

      <div aria-hidden className="absolute inset-0 -z-10 lg:hidden">
        <Image
          src={HERO_MAIN_IMAGE}
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-950/60 to-slate-950/90" />
      </div>

      <Container className="grid gap-10 py-12 sm:py-16 lg:min-h-[calc(100dvh-72px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-center lg:gap-16 lg:py-20 xl:py-24">
        <div className="max-w-xl">
          <span
            className="home-rise inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-xs font-semibold text-white backdrop-blur lg:border-primary/20 lg:bg-secondary lg:text-secondary-foreground lg:backdrop-blur-none"
            style={{ animationDelay: "60ms" }}
          >
            <BadgeCheck className="size-4" aria-hidden />
            Dành cho người thuê
          </span>

          <h1
            id="home-hero-title"
            className="home-rise mt-5 text-display font-extrabold text-white lg:text-foreground"
            style={{ animationDelay: "140ms" }}
          >
            Thuê nhà nhẹ nhàng, sống an tâm.
          </h1>

          <p
            className="home-rise mt-4 max-w-md text-base leading-relaxed text-white/85 sm:text-lg lg:text-muted-foreground"
            style={{ animationDelay: "220ms" }}
          >
            Tìm phòng phù hợp, hợp đồng rõ ràng, hóa đơn minh bạch. Tất cả trong
            một nơi.
          </p>

          <div className="home-rise mt-7" style={{ animationDelay: "300ms" }}>
            <QuickSearch regions={regionCatalog} amenities={amenityList} />
            <p className="mt-3 text-sm text-white/80 lg:text-muted-foreground">
              Muốn xem tin đăng tự do?{" "}
              <Link
                href="/tin-dang"
                className="font-semibold text-primary underline-offset-4 hover:underline"
              >
                Khám phá chợ tin đăng
              </Link>
            </p>
          </div>
        </div>

        <div
          className="home-fade relative mx-auto hidden w-full max-w-[440px] lg:mx-0 lg:block"
          style={{ animationDelay: "200ms" }}
        >
          <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[2rem] border border-border bg-surface-sunken shadow-pop">
            <Image
              src={HERO_MAIN_IMAGE}
              alt="Phòng thuê sáng sủa với cửa sổ lớn và ánh sáng tự nhiên"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 440px"
              className="object-cover"
            />
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-transparent"
            />
          </div>

          <div className="absolute -bottom-7 -left-6 hidden w-40 overflow-hidden rounded-2xl border border-border bg-surface-sunken shadow-pop sm:block lg:w-44">
            <div className="relative aspect-square">
              <Image
                src={HERO_SIDE_IMAGE}
                alt="Góc sinh hoạt gọn gàng trong căn hộ cho thuê"
                fill
                sizes="176px"
                className="object-cover"
              />
            </div>
          </div>

          <div className="absolute bottom-5 right-3 flex items-center gap-3 rounded-2xl border border-border/80 bg-card/95 px-3.5 py-2.5 shadow-pop backdrop-blur sm:right-4">
            <span className="flex size-9 items-center justify-center rounded-xl bg-status-green-bg text-status-green-fg">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-tight text-foreground">
                Đặt cọc minh bạch
              </p>
              <p className="text-xs text-muted-foreground">Xác nhận hai chiều</p>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
