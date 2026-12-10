"use client";

import { Images } from "lucide-react";
import { useRef, useState } from "react";
import { ImageWithFallback } from "@/components/property/image-with-fallback";
import {
  GalleryLightbox,
  type LightboxImage,
} from "@/components/property/detail/gallery-lightbox";
import { cn } from "@/lib/utils";

interface GalleryMosaicProps {
  images: LightboxImage[];
  alt: string;
  variant?: "room" | "hero";
  priority?: boolean;
  className?: string;
}

const HEIGHT_CLASS = {
  room: "h-[280px] sm:h-[360px] lg:h-[440px]",
  hero: "h-[320px] sm:h-[420px] lg:h-[500px]",
} as const;

const RADIUS_CLASS = {
  room: "rounded-2xl",
  hero: "",
} as const;

export function GalleryMosaic({
  images,
  alt,
  variant = "room",
  priority = false,
  className,
}: GalleryMosaicProps) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  const total = images.length;
  const radius = RADIUS_CLASS[variant];
  const height = HEIGHT_CLASS[variant];
  const mobileGutter = variant === "hero" ? "px-4" : "";

  const openAt = (index: number) => {
    setActive(index);
    setOpen(true);
  };

  const scrollToSlide = (index: number) => {
    const track = trackRef.current;
    const slide = track?.children.item(index) as HTMLElement | null;

    if (slide !== null) {
      slide.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  };

  if (total === 0) {
    return (
      <div className={className}>
        <ImageWithFallback
          src={null}
          alt={alt}
          ratio="wide"
          className={cn(radius, height)}
        />
      </div>
    );
  }

  const tiles = images.slice(0, 3);
  const remaining = total - tiles.length;
  const overlayLabel =
    remaining > 0 ? `+${remaining} ảnh` : "Xem tất cả ảnh";

  return (
    <div className={className}>
      <div
        className={cn(
          "hidden overflow-hidden lg:grid",
          height,
          radius,
          tiles.length === 1
            ? "grid-cols-1"
            : tiles.length === 2
              ? "grid-cols-2 gap-2"
              : "grid-cols-3 grid-rows-2 gap-2",
        )}
      >
        {tiles.map((image, index) => {
          const isHeroTile = index === 0 && tiles.length === 3;
          const isLast = index === tiles.length - 1;

          return (
            <button
              key={image.id}
              type="button"
              onClick={() => openAt(index)}
              aria-label={`Xem ảnh ${index + 1} — ${alt}`}
              className={cn(
                "group relative min-h-0 overflow-hidden bg-surface-sunken outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                isHeroTile && "col-span-2 row-span-2",
              )}
            >
              <ImageWithFallback
                src={image.url}
                alt={image.alt ?? `${alt} — ảnh ${index + 1}`}
                ratio="wide"
                priority={priority && index === 0}
                sizes={
                  isHeroTile || tiles.length === 1
                    ? "(max-width: 1024px) 100vw, 66vw"
                    : "(max-width: 1024px) 50vw, 34vw"
                }
                className="aspect-auto h-full w-full"
                imageClassName="transition-transform duration-500 ease-out-expo group-hover:scale-[1.03]"
              />
              {isLast && (
                <span className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-lg bg-black/60 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
                  <Images className="size-3.5" aria-hidden />
                  {overlayLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="lg:hidden">
        <div className={cn("mb-2 flex items-center justify-between gap-2", mobileGutter)}>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-2.5 py-1 text-xs font-medium text-muted-foreground">
            <Images className="size-3.5" aria-hidden />
            <span className="tabular-nums">
              {Math.min(active + 1, total)}/{total} ảnh
            </span>
          </span>
          <button
            type="button"
            onClick={() => openAt(0)}
            className="rounded-md text-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Xem tất cả ảnh
          </button>
        </div>

        <div
          ref={trackRef}
          onScroll={(event) => {
            const track = event.currentTarget;
            const slide = track.children.item(0) as HTMLElement | null;
            const step = slide?.offsetWidth ?? track.clientWidth;

            if (step > 0) {
              setActive(Math.round(track.scrollLeft / step));
            }
          }}
          className="no-scrollbar flex snap-x snap-mandatory gap-2 overflow-x-auto"
        >
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => openAt(index)}
              aria-label={`Xem ảnh ${index + 1} — ${alt}`}
              className="relative w-[86%] shrink-0 snap-center overflow-hidden rounded-xl bg-surface-sunken outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:w-[64%]"
            >
              <ImageWithFallback
                src={image.url}
                alt={image.alt ?? `${alt} — ảnh ${index + 1}`}
                ratio="room"
                priority={priority && index === 0}
                sizes="(max-width: 1024px) 86vw, 40vw"
                className={radius === "" ? "rounded-xl" : radius}
              />
            </button>
          ))}
        </div>

        {total > 1 && (
          <div className={cn("mt-2 flex justify-center gap-1.5", mobileGutter)}>
            {images.slice(0, 6).map((image, index) => (
              <button
                key={image.id}
                type="button"
                onClick={() => scrollToSlide(index)}
                aria-label={`Đến ảnh ${index + 1}`}
                aria-current={index === active ? "true" : undefined}
                className={cn(
                  "h-1.5 rounded-full transition-all",
                  index === active
                    ? "w-5 bg-primary"
                    : "w-1.5 bg-border hover:bg-muted-foreground/40",
                )}
              />
            ))}
          </div>
        )}
      </div>

      <GalleryLightbox
        images={images}
        alt={alt}
        index={active}
        open={open}
        onOpenChange={setOpen}
        onIndexChange={setActive}
      />
    </div>
  );
}
