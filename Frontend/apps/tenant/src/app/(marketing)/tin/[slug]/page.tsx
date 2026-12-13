import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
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
  searchListings,
} from "@/lib/listing-data";
import { formatArea, formatDate } from "@/lib/format";
import { ListingCard } from "@/components/marketplace/listing-card";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const detail = await getListingDetail(slug);

  if (detail === null) {
    return { title: "Không tìm thấy tin đăng | NhaTro" };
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
    title: `${detail.listing.title} | NhaTro`,
    description,
    alternates: { canonical: `${SITE_URL}/tin/${detail.listing.slug}` },
    openGraph: {
      title: detail.listing.title,
      description,
      type: "article",
      locale: "vi_VN",
      siteName: "NhaTro",
      url: `${SITE_URL}/tin/${detail.listing.slug}`,
      images:
        detail.images[0]?.url === undefined || detail.images[0]?.url === null
          ? undefined
          : [{ url: detail.images[0].url }],
    },
    other: { "article:section": location },
  };
}

export default async function ListingDetailPage({ params }: PageProps) {
  const { slug } = await params;
  const detail = await getListingDetail(slug);

  if (detail === null) notFound();

  const { listing, room, images, amenities } = detail;
  const primary = images.find((image) => image.isPrimary) ?? images[0];
  const gallery = images.filter((image) => image.id !== primary?.id).slice(0, 4);
  const locationText = [
    listing.location.address,
    listing.location.wardName,
    listing.location.districtName,
    listing.location.provinceName,
  ]
    .filter((part): part is string => part !== null && part !== "")
    .join(", ");

  let related: Awaited<ReturnType<typeof searchListings>>["items"] = [];

  try {
    const result = await searchListings({
      category: listing.category,
      limit: 3,
      sort: "newest",
    });
    related = result.items.filter((item) => item.id !== listing.id).slice(0, 3);
  } catch {
    related = [];
  }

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
            <span className="rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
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
                  : `${Number(listing.depositAmount).toLocaleString("vi-VN")} đ`}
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
                    {listing.contact.phone}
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

      {related.length > 0 && (
        <section className="mt-12">
          <div className="mb-4 flex items-end justify-between gap-3">
            <h2 className="text-xl font-bold text-foreground">
              Tin tương tự
            </h2>
            <Link
              href={`/tin-dang?category=${listing.category}`}
              className="text-sm font-medium text-primary hover:underline"
            >
              Xem tất cả
            </Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <ListingCard key={item.id} listing={item} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
