"use client";

import Link from "next/link";
import { Heart, Loader2, MapPin, Maximize, Sparkles } from "lucide-react";
import type { ListingCard } from "@repo/types";
import { ImageWithFallback } from "@/components/property/image-with-fallback";
import { PriceTag } from "@/components/property/price-tag";
import { formatArea, formatMoney } from "@/lib/format";
import { categoryLabel, categoryTheme } from "@/lib/listing-categories";
import { cn } from "@/lib/utils";

interface FavoriteListingCardProps {
  listing: ListingCard;
  removing: boolean;
  onRemove: (listing: ListingCard) => void;
}

function locationOf(listing: ListingCard): string {
  const parts = [
    listing.location.wardName,
    listing.location.districtName,
    listing.location.provinceName,
  ].filter((part): part is string => part !== null && part !== "");

  return parts.length > 0 ? parts.join(", ") : listing.location.address;
}

export function FavoriteListingCard({
  listing,
  removing,
  onRemove,
}: FavoriteListingCardProps) {
  const isVip = listing.tier === "vip";
  const theme = categoryTheme(listing.category);

  return (
    <li className="group relative overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card transition-[transform,box-shadow] duration-300 ease-out-expo hover:-translate-y-0.5 hover:shadow-pop focus-within:ring-2 focus-within:ring-ring">
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", theme.accent)} />
      <Link
        href={`/tin/${listing.slug}`}
        className="flex gap-3 p-3 focus-visible:outline-none sm:gap-4 sm:p-4"
      >
        <div className="relative w-24 shrink-0 overflow-hidden rounded-xl sm:w-36">
          <ImageWithFallback
            src={listing.primaryImageUrl}
            alt={listing.title}
            ratio="room"
            sizes="(max-width: 640px) 96px, 144px"
            imageClassName="transition-transform duration-500 ease-out-expo group-hover:scale-[1.04]"
          />
          <span
            className={cn(
              "absolute left-2 top-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
              isVip
                ? "bg-amber-400 text-amber-950"
                : theme.badge,
            )}
          >
            {isVip && <Sparkles className="size-3" aria-hidden />}
            {isVip ? "Tin VIP" : categoryLabel(listing.category)}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1 pr-10">
          <h3 className="line-clamp-1 text-sm font-bold text-foreground group-hover:text-primary sm:text-base">
            {listing.title}
          </h3>

          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            <span className="line-clamp-1">{locationOf(listing)}</span>
          </p>

          {listing.area !== null && (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Maximize className="size-3.5" aria-hidden />
              {formatArea(listing.area)}
            </p>
          )}

          <div className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 pt-1">
            <PriceTag amount={listing.price} size="md" />
            {listing.depositAmount !== null && (
              <span className="text-xs font-medium text-muted-foreground">
                Tiền cọc {formatMoney(listing.depositAmount)}
              </span>
            )}
          </div>
        </div>
      </Link>

      <button
        type="button"
        onClick={() => onRemove(listing)}
        disabled={removing}
        aria-label={`Bỏ lưu tin ${listing.title}`}
        className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised/95 px-2.5 py-1.5 text-xs font-semibold text-foreground shadow-card backdrop-blur transition-colors hover:border-destructive/40 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
      >
        {removing ? (
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
        ) : (
          <Heart className="size-3.5 fill-destructive text-destructive" aria-hidden />
        )}
        <span className="hidden sm:inline">Bỏ lưu</span>
      </button>
    </li>
  );
}
