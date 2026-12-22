import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buildPaginationRange } from "@repo/ui/pagination";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Eye,
  MapPin,
  Maximize,
  Phone,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { ImageWithFallback } from "@/components/property/image-with-fallback";
import { PriceTag } from "@/components/property/price-tag";
import { BookingPanel } from "@/components/property/detail/booking-card";
import { SaveButton } from "@/components/property/detail/save-button";
import {
  categoryLabel,
  getListingDetail,
  getPublicListingReviews,
  getSimilarListings,
} from "@/lib/listing-data";
import { categoryTheme } from "@/lib/listing-categories";
import { formatArea, formatDate, formatMoney, formatPhone } from "@/lib/format";
import { ListingCard } from "@/components/marketplace/listing-card";
import { PublicReviewsSection } from "@/components/portal/reviews/public-reviews-section";
import { cn } from "@/lib/utils";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

type SearchParams = Record<string, string | string[] | undefined>;

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<SearchParams>;
};

const readSimilarPage = (params: SearchParams): number => {
  const raw = params.similarPage;
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 1;
};

const similarHref = (slug: string, page: number): string =>
  page <= 1
    ? `/tin/${slug}#tin-tuong-tu`
    : `/tin/${slug}?similarPage=${page}#tin-tuong-tu`;

const readReviewPage = (params: SearchParams): number => {
  const raw = params.page;
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 1;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getListingDetail(slug);

  if (detail === null) {
    return { title: "Không tìm thấy tin đăng · Rental Light" };
  }

  const location = [
    detail.listing.location.wardName,
    detail.listing.location.districtName,
    detail.listing.location.provinceName,
  ]
    .filter((part): part is string => part !== null && part !== "")
    .join(", ");
  const description = detail.listing.description.slice(0, 180);

  return {
    title: `${detail.listing.title} · Rental Light`,
    description,
    alternates: { canonical: `${SITE_URL}/tin/${detail.listing.slug}` },
    openGraph: {
      title: detail.listing.title,
      description,
      type: "article",
      locale: "vi_VN",
      siteName: "Rental Light",
      url: `${SITE_URL}/tin/${detail.listing.slug}`,
      images:
        detail.images[0]?.url === undefined || detail.images[0]?.url === null
          ? undefined
          : [{ url: detail.images[0].url }],
    },
    other: { "article:section": location },
  };
}

export default async function ListingDetailPage({
  params,
  searchParams,
}: PageProps) {
  const { slug } = await params;
  const detail = await getListingDetail(slug);

  if (detail === null) notFound();

  const { listing, room, images, amenities } = detail;
  const theme = categoryTheme(listing.category);
  const primary =
    images.find((image) => image.isPrimary && image.url !== null) ??
    images.find((image) => image.url !== null) ??
    images[0];
  const gallery = images
    .filter(
      (image) =>
        image.id !== primary?.id && image.url !== null && image.url !== "",
    )
    .slice(0, 4);
  const locationText = [
    listing.location.address,
    listing.location.wardName,
    listing.location.districtName,
    listing.location.provinceName,
  ]
    .filter((part): part is string => part !== null && part !== "")
    .join(", ");

  const query = await searchParams;
  const similarPage = readSimilarPage(query);
  const similarResult = await getSimilarListings(listing.slug, similarPage, 9);
  const similarItems = similarResult.ok ? similarResult.data.items : [];
  const similarTotalPages = similarResult.ok
    ? similarResult.data.pagination.totalPages
    : 1;

  const reviewPage = readReviewPage(query);
  const reviews = await getPublicListingReviews(listing.slug, reviewPage, 5);
  const reviewTotalPages = Math.max(1, reviews.pagination.totalPages);

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-10">
      <nav className="mb-4 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
        <Link href="/" className="hover:text-primary">
          Trang chủ
        </Link>
        <span aria-hidden>/</span>
        <Link href="/tin-dang" className="hover:text-primary">
          Tin cho thuê
        </Link>
        <span aria-hidden>/</span>
        <Link
          href={`/tin-dang?category=${listing.category}`}
          className="hover:text-primary"
        >
          {categoryLabel(listing.category)}
        </Link>
      </nav>

      {listing.expired && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">Tin đăng đã hết hạn</p>
            <p className="mt-1 text-destructive/80">
              {listing.expiredWarning ??
                "Thông tin có thể không còn chính xác. Thông tin liên hệ đã được ẩn."}
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold",
                theme.badge,
              )}
            >
              {categoryLabel(listing.category)}
            </span>
            {listing.tier === "vip" && (
              <span className="rounded-full bg-amber-400 px-3 py-1 text-xs font-semibold text-amber-950">
                Tin VIP
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Eye className="size-3.5" aria-hidden />
              {listing.viewCount.toLocaleString("vi-VN")} lượt xem
            </span>
            <SaveButton
              listingId={listing.id}
              variant="default"
              className="ml-auto"
            />
          </div>

          <h1 className="text-2xl font-extrabold leading-tight tracking-tight text-foreground sm:text-3xl">
            {listing.title}
          </h1>

          <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{locationText}</span>
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-surface-raised p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Giá thuê
              </p>
              <PriceTag amount={listing.price} size="md" className="mt-1" />
            </div>
            <div className="rounded-xl border border-border bg-surface-raised p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Diện tích
              </p>
              <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-foreground">
                <Maximize className="size-4" aria-hidden />
                {listing.area === null ? "Đang cập nhật" : formatArea(listing.area)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface-raised p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Tiền cọc
              </p>
              <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-foreground">
                <Wallet className="size-4" aria-hidden />
                {listing.depositAmount === null
                  ? "Thỏa thuận"
                  : formatMoney(listing.depositAmount)}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-surface-raised p-3">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Ngày đăng
              </p>
              <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-foreground">
                <CalendarDays className="size-4" aria-hidden />
                {listing.publishedAt === null
                  ? "Chưa duyệt"
                  : formatDate(listing.publishedAt)}
              </p>
            </div>
          </div>

          <div className="mt-6 overflow-hidden rounded-2xl border border-border bg-muted">
            <div className="relative">
              <ImageWithFallback
                src={primary?.url ?? null}
                alt={listing.title}
                ratio="video"
                sizes="(max-width: 1024px) 100vw, 760px"
                priority
              />
            </div>
            {gallery.length > 0 && (
              <div className="grid grid-cols-2 gap-1 p-1 sm:grid-cols-4">
                {gallery.map((image) => (
                  <div key={image.id} className="relative overflow-hidden rounded-lg">
                    <ImageWithFallback
                      src={image.url}
                      alt={`${listing.title} — ảnh ${image.sortOrder + 1}`}
                      ratio="room"
                      sizes="(max-width: 640px) 50vw, 190px"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          <section className="mt-8">
            <h2 className="text-lg font-bold text-foreground">Mô tả tin đăng</h2>
            <div className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
              {listing.description}
            </div>
          </section>

          {amenities.length > 0 && (
            <section className="mt-8">
              <h2 className="text-lg font-bold text-foreground">Tiện ích</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {amenities.map((amenity) => (
                  <span
                    key={amenity.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3 py-1.5 text-sm text-foreground"
                  >
                    <CheckCircle2 className="size-4 text-status-green-fg" aria-hidden />
                    {amenity.name}
                  </span>
                ))}
              </div>
            </section>
          )}

          <section className="mt-8 rounded-xl border border-border bg-surface-raised p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold text-foreground">
              <ShieldCheck className="size-4 text-primary" aria-hidden />
              Lưu ý khi thuê
            </h2>
            <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
              <li>• Xem phòng trực tiếp và kiểm tra giấy tờ trước khi đặt cọc.</li>
              <li>• Không chuyển tiền cho người lạ khi chưa xác minh thông tin.</li>
              <li>• Thỏa thuận rõ giá thuê, tiền cọc, điện nước và thời hạn hợp đồng.</li>
            </ul>
          </section>

          <PublicReviewsSection
            slug={listing.slug}
            listingId={listing.id}
            listingTitle={listing.title}
            items={reviews.items}
            summary={reviews.summary}
            page={Math.min(reviewPage, reviewTotalPages)}
            totalPages={reviewTotalPages}
          />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {room !== null && !listing.expired && (
            <BookingPanel
              room={{
                id: room.id,
                roomNumber: room.roomNumber,
                priceRoom: listing.price,
                depositAmount: listing.depositAmount ?? listing.price,
                status: room.status,
              }}
              houseName={room.houseName}
              allowDirectPayment={room.allowDirectPayment}
              className="lg:static"
            />
          )}

          {listing.expired ? (
            <div className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Liên hệ người đăng
              </p>
              <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                Tin đã hết hạn nên thông tin liên hệ đã được ẩn. Hãy chọn một
                tin còn hiệu lực để liên hệ chủ trọ.
              </p>
              <Link
                href="/tin-dang"
                className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Xem tin còn hiệu lực
              </Link>
            </div>
          ) : (
            <div className="rounded-2xl border border-border bg-surface-raised p-5 shadow-card">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">
                Liên hệ người đăng
              </p>
              <p className="mt-2 text-lg font-bold text-foreground">
                {listing.contact.name ?? "Chủ tin"}
              </p>
              {listing.contact.phone !== null ? (
                <>
                  <a
                    href={`tel:${listing.contact.phone}`}
                    className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
                  >
                    <Phone className="size-4" aria-hidden />
                    {formatPhone(listing.contact.phone)}
                  </a>
                  <p className="mt-2 text-center text-xs text-muted-foreground">
                    Bấm để gọi trực tiếp
                  </p>
                </>
              ) : (
                <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                  Người đăng chưa cung cấp số điện thoại.
                </p>
              )}

              <div className="mt-5 border-t border-border pt-4 text-xs text-muted-foreground">
                <p className="flex items-center justify-between">
                  <span>Mã tin</span>
                  <span className="font-semibold text-foreground">
                    #{listing.id}
                  </span>
                </p>
                <p className="mt-2 flex items-center justify-between">
                  <span>Hết hạn</span>
                  <span className="font-semibold text-foreground">
                    {listing.expiresAt === null
                      ? "—"
                      : formatDate(listing.expiresAt)}
                  </span>
                </p>
              </div>
            </div>
          )}

          <div className="mt-4 rounded-2xl border border-dashed border-primary/30 bg-secondary/50 p-5">
            <p className="text-sm font-semibold text-secondary-foreground">
              Có phòng cho thuê?
            </p>
            <p className="mt-1 text-xs text-secondary-foreground/80">
              Đăng tin tiếp cận hàng nghìn người thuê mỗi ngày.
            </p>
            <Link
              href="/dang-tin"
              className="mt-3 inline-flex w-full items-center justify-center rounded-xl border border-primary bg-surface-raised px-4 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
            >
              Đăng tin ngay
            </Link>
          </div>
        </aside>
      </div>

      {similarItems.length > 0 && (
        <section id="tin-tuong-tu" className="mt-12 scroll-mt-24">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="text-xl font-bold text-foreground">
              Tin tương tự
            </h2>
            <Link
              href={`/tin-dang?category=${listing.category}&provinceName=${encodeURIComponent(listing.location.provinceName)}`}
              className="text-sm font-medium text-primary hover:underline"
            >
              Xem tất cả
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {similarItems.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>

          {similarTotalPages > 1 && (
            <nav
              aria-label="Phân trang tin tương tự"
              className="mt-8 flex flex-wrap items-center justify-center gap-2"
            >
              <Link
                aria-disabled={similarPage <= 1}
                href={similarHref(listing.slug, Math.max(1, similarPage - 1))}
                className={cn(
                  "rounded-lg border border-border px-3 py-2 text-sm",
                  similarPage <= 1
                    ? "pointer-events-none opacity-40"
                    : "hover:border-primary/40",
                )}
              >
                Trước
              </Link>

              {buildPaginationRange(similarPage, similarTotalPages).map(
                (item, index) =>
                  item === "ellipsis" ? (
                    <span
                      key={`ellipsis-${index}`}
                      aria-hidden
                      className="px-2 text-sm text-muted-foreground"
                    >
                      …
                    </span>
                  ) : (
                    <Link
                      key={item}
                      href={similarHref(listing.slug, item)}
                      aria-current={item === similarPage ? "page" : undefined}
                      className={cn(
                        "min-w-9 rounded-lg border px-3 py-2 text-center text-sm",
                        item === similarPage
                          ? "border-primary bg-primary font-semibold text-primary-foreground"
                          : "border-border hover:border-primary/40",
                      )}
                    >
                      {item}
                    </Link>
                  ),
              )}

              <Link
                aria-disabled={similarPage >= similarTotalPages}
                href={similarHref(
                  listing.slug,
                  Math.min(similarTotalPages, similarPage + 1),
                )}
                className={cn(
                  "rounded-lg border border-border px-3 py-2 text-sm",
                  similarPage >= similarTotalPages
                    ? "pointer-events-none opacity-40"
                    : "hover:border-primary/40",
                )}
              >
                Sau
              </Link>
            </nav>
          )}
        </section>
      )}
    </div>
  );
}
