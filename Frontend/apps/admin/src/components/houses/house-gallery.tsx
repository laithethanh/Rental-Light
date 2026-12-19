import type { HouseImage } from "@repo/types";
import { Button, EmptyState, Modal, Skeleton, cn } from "@repo/ui";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  ImageOff,
  RefreshCw,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";

export interface HouseGalleryProps {
  images: readonly HouseImage[];
  onReload?: () => void;
  reloading?: boolean;
}

function sortImages(images: readonly HouseImage[]): HouseImage[] {
  return [...images].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.id - b.id;
  });
}

interface GalleryTileProps {
  image: HouseImage;
  index: number;
  primary: boolean;
  extraCount: number;
  onOpen: (index: number) => void;
}

function GalleryTile({
  image,
  index,
  primary,
  extraCount,
  onOpen,
}: GalleryTileProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const frameClass = cn(
    "relative block w-full overflow-hidden rounded-xl border border-border bg-muted/40",
    primary
      ? "aspect-[16/10] sm:col-span-2 lg:col-span-2 lg:row-span-2 lg:aspect-auto lg:min-h-[280px]"
      : "aspect-[4/3]",
  );
  const alt = `Ảnh nhà ${index + 1}`;

  if (image.url === null || failed) {
    return (
      <div
        className={cn(
          frameClass,
          "flex flex-col items-center justify-center gap-1.5 px-3 text-center",
        )}
      >
        <ImageOff
          className="size-5 text-muted-foreground"
          strokeWidth={1.8}
          aria-hidden
        />
        <p className="text-xs text-muted-foreground">Không tải được ảnh</p>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpen(index)}
      aria-label={`Phóng to ${alt.toLowerCase()}`}
      className={cn(
        frameClass,
        "group cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      )}
    >
      {!loaded ? <Skeleton className="absolute inset-0 rounded-none" /> : null}
      <img
        src={image.url}
        alt={alt}
        loading="lazy"
        decoding="async"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={cn(
          "absolute inset-0 h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]",
          !loaded && "opacity-0",
        )}
      />

      {primary ? (
        <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur-sm">
          Ảnh chính
        </span>
      ) : null}

      {extraCount > 0 ? (
        <span className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-white">
          <span className="text-2xl font-semibold tabular-nums">
            +{extraCount}
          </span>
          <span className="text-xs">ảnh khác</span>
        </span>
      ) : null}

      <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 bg-gradient-to-t from-black/65 to-transparent px-3 py-2 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        <Eye className="size-3.5" strokeWidth={1.9} aria-hidden />
        Bấm để phóng to
      </span>
    </button>
  );
}

function LightboxImage({ url, alt }: { url: string; alt: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
        <ImageOff
          className="size-8 text-muted-foreground"
          strokeWidth={1.6}
          aria-hidden
        />
        <p className="text-sm font-medium text-muted-foreground">
          Không tải được ảnh
        </p>
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      onError={() => setFailed(true)}
      className="max-h-[68dvh] max-w-full rounded-lg object-contain"
    />
  );
}

export function HouseGallery({
  images,
  onReload,
  reloading = false,
}: HouseGalleryProps) {
  const sortedImages = useMemo(() => sortImages(images), [images]);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const visibleImages = sortedImages.slice(0, 5);
  const extraCount = Math.max(0, sortedImages.length - visibleImages.length);
  const activeIndex =
    lightboxIndex !== null && lightboxIndex < sortedImages.length
      ? lightboxIndex
      : null;
  const activeImage = activeIndex === null ? null : (sortedImages[activeIndex] ?? null);
  const lightboxOpen = activeIndex !== null && activeImage !== null;
  const imageCount = sortedImages.length;

  useEffect(() => {
    if (!lightboxOpen || imageCount <= 1) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        setLightboxIndex((current) =>
          current === null ? current : (current - 1 + imageCount) % imageCount,
        );
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        setLightboxIndex((current) =>
          current === null ? current : (current + 1) % imageCount,
        );
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, imageCount]);

  const openAt = (index: number) => {
    const image = sortedImages[index];

    if (image === undefined || image.url === null) return;

    setLightboxIndex(index);
  };

  const showPrevious = () => {
    if (imageCount <= 1) return;

    setLightboxIndex((current) =>
      current === null ? current : (current - 1 + imageCount) % imageCount,
    );
  };

  const showNext = () => {
    if (imageCount <= 1) return;

    setLightboxIndex((current) =>
      current === null ? current : (current + 1) % imageCount,
    );
  };

  return (
    <section className="rounded-xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Ảnh nhà
            {imageCount > 0 ? (
              <span className="ml-1 font-normal text-muted-foreground tabular-nums">
                ({imageCount})
              </span>
            ) : null}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            Ảnh được tải qua liên kết ký có thời hạn. Bấm vào ảnh để phóng to.
          </p>
        </div>

        {onReload !== undefined ? (
          <Button
            variant="outline"
            size="sm"
            loading={reloading}
            leftIcon={<RefreshCw aria-hidden />}
            onClick={onReload}
          >
            Tải lại ảnh
          </Button>
        ) : null}
      </div>

      <div className="p-4 sm:p-5">
        {visibleImages.length === 0 ? (
          <EmptyState
            compact
            icon={<ImageOff className="size-4" strokeWidth={1.8} />}
            title="Chưa có ảnh"
            description="Chủ trọ chưa tải ảnh nào cho nhà này."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {visibleImages.map((image, index) => (
              <GalleryTile
                key={`${image.id}:${image.url ?? "none"}`}
                image={image}
                index={index}
                primary={index === 0}
                extraCount={
                  index === visibleImages.length - 1 ? extraCount : 0
                }
                onOpen={openAt}
              />
            ))}
          </div>
        )}
      </div>

      {lightboxOpen && activeImage !== null && activeIndex !== null ? (
        <Modal
          open
          onOpenChange={(open) => {
            if (!open) setLightboxIndex(null);
          }}
          title={`Ảnh nhà (${activeIndex + 1}/${imageCount})`}
          description="Dùng ← → để chuyển ảnh. Bấm Esc hoặc nút đóng để thoát."
          size="2xl"
          className="sm:max-w-5xl"
          footer={
            <Button
              variant="outline"
              size="md"
              onClick={() => setLightboxIndex(null)}
            >
              Đóng
            </Button>
          }
        >
          <div className="space-y-3">
            <div className="relative flex items-center justify-center rounded-xl bg-muted/30 p-2 sm:p-4">
              {imageCount > 1 ? (
                <button
                  type="button"
                  aria-label="Ảnh trước"
                  onClick={showPrevious}
                  className="absolute top-1/2 left-2 z-10 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/90 text-foreground shadow-sm transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:left-3"
                >
                  <ChevronLeft
                    className="size-5"
                    strokeWidth={1.9}
                    aria-hidden
                  />
                </button>
              ) : null}

              {activeImage.url === null ? (
                <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
                  <ImageOff
                    className="size-8 text-muted-foreground"
                    strokeWidth={1.6}
                    aria-hidden
                  />
                  <p className="text-sm font-medium text-muted-foreground">
                    Không tải được ảnh
                  </p>
                </div>
              ) : (
                <LightboxImage
                  key={`${activeImage.id}:${activeImage.url}`}
                  url={activeImage.url}
                  alt={`Ảnh nhà ${activeIndex + 1}`}
                />
              )}

              {imageCount > 1 ? (
                <button
                  type="button"
                  aria-label="Ảnh sau"
                  onClick={showNext}
                  className="absolute top-1/2 right-2 z-10 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/90 text-foreground shadow-sm transition-colors hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:right-3"
                >
                  <ChevronRight
                    className="size-5"
                    strokeWidth={1.9}
                    aria-hidden
                  />
                </button>
              ) : null}
            </div>

            {imageCount > 1 ? (
              <div
                className="flex gap-2 overflow-x-auto pb-1 no-scrollbar"
                aria-label="Danh sách ảnh thu nhỏ"
              >
                {sortedImages.map((image, index) => (
                  <button
                    key={image.id}
                    type="button"
                    aria-label={`Xem ảnh ${index + 1}`}
                    aria-current={index === activeIndex ? "true" : undefined}
                    onClick={() => setLightboxIndex(index)}
                    className={cn(
                      "relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border-2 bg-muted/40 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      index === activeIndex
                        ? "border-primary"
                        : "border-transparent opacity-70 hover:opacity-100",
                    )}
                  >
                    {image.url !== null ? (
                      <img
                        src={image.url}
                        alt=""
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full items-center justify-center">
                        <ImageOff
                          className="size-4 text-muted-foreground"
                          aria-hidden
                        />
                      </span>
                    )}
                  </button>
                ))}
              </div>
            ) : null}

            <p className="text-center text-xs text-muted-foreground">
              Ảnh {activeIndex + 1} / {imageCount}
              {imageCount > 1 ? " · Dùng ← → để chuyển ảnh" : ""}
            </p>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
