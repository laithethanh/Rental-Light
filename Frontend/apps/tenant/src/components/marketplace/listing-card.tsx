import Link from "next/link";
import { AlertTriangle, Eye, MapPin, Maximize, Sparkles } from "lucide-react";
import type { ListingCard as ListingCardType } from "@repo/types";
import { SaveButton } from "@/components/property/detail/save-button";
import { ImageWithFallback } from "@/components/property/image-with-fallback";
import { PriceTag } from "@/components/property/price-tag";
import { formatArea } from "@/lib/format";
import { categoryLabel, categoryTheme } from "@/lib/listing-categories";
import { cn } from "@/lib/utils";

interface ListingCardProps {
  listing: ListingCardType;
  priority?: boolean;
  className?: string;
}

const locationText = (listing: ListingCardType): string => {
  const parts = [
    listing.location.wardName,
    listing.location.districtName,
    listing.location.provinceName,
  ].filter((part): part is string => part !== null && part !== "");

  return parts.length > 0 ? parts.join(", ") : listing.location.address;
};

export function ListingCard({
  listing,
  priority = false,
  className,
}: ListingCardProps) {
  const isVip = listing.tier === "vip";
  const theme = categoryTheme(listing.category);

  return (
    <Link
      href={`/tin/${listing.slug}`}
      className={cn(
        "group flex flex-col overflow-hidden rounded-xl border bg-surface-raised shadow-card transition-[transform,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-pop focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isVip
          ? "border-amber-300 hover:border-amber-400 dark:border-amber-700 dark:hover:border-amber-600"
          : cn(theme.border, theme.hoverBorder),
        className,
      )}
    >
      <span aria-hidden className={cn("h-1 w-full shrink-0", theme.accent)} />
      <div className="relative">
        <ImageWithFallback
          src={listing.primaryImageUrl}
          alt={`${listing.title} tại ${locationText(listing)}`}
          ratio="wide"
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          priority={priority}
          imageClassName="transition-transform duration-500 ease-out-expo group-hover:scale-[1.03]"
        />

        <SaveButton
          listingId={listing.id}
          className="absolute right-3 top-3 bg-surface-raised/95 shadow-card"
        />

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {isVip && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-semibold text-amber-950">
              <Sparkles className="size-3" aria-hidden />
              Tin VIP
            </span>
          )}
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold",
              theme.badge,
            )}
          >
            {categoryLabel(listing.category)}
          </span>
          {listing.expired && (
            <span className="inline-flex items-center gap-1 rounded-full bg-destructive px-2.5 py-1 text-[11px] font-semibold text-destructive-foreground">
              <AlertTriangle className="size-3" aria-hidden />
              Hết hạn
            </span>
          )}
        </div>

        {listing.status === "expired" && (
          <div className="absolute inset-x-0 bottom-0 bg-destructive/90 px-3 py-1.5 text-center text-[11px] font-medium text-white">
            Tin đã hết hạn — thông tin có thể không còn chính xác
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 text-base font-bold leading-snug text-foreground group-hover:text-primary">
          {listing.title}
        </h3>

        <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="size-4 shrink-0" aria-hidden />
          <span className="line-clamp-1">{locationText(listing)}</span>
        </p>

        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {listing.area !== null && (
            <span className="inline-flex items-center gap-1">
              <Maximize className="size-3.5" aria-hidden />
              {formatArea(listing.area)}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Eye className="size-3.5" aria-hidden />
            {listing.viewCount.toLocaleString("vi-VN")} lượt xem
          </span>
        </div>

        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div>
            <span className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Giá thuê
            </span>
            <PriceTag amount={listing.price} size="md" />
          </div>
          {listing.depositAmount !== null && (
            <span className="text-right text-[11px] text-muted-foreground">
              Cọc
              <br />
              <span className="text-xs font-semibold text-foreground">
                {Number(listing.depositAmount).toLocaleString("vi-VN")} đ
              </span>
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
