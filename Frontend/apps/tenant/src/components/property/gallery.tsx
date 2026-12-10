"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { ImageWithFallback } from "@/components/property/image-with-fallback";
import { cn } from "@/lib/utils";

export interface GalleryImage {
  id: number;
  url: string | null;
  alt?: string;
}

interface GalleryProps {
  images: GalleryImage[];
  alt: string;
  className?: string;
}

export function Gallery({ images, alt, className }: GalleryProps) {
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);

  if (images.length === 0) {
    return (
      <ImageWithFallback
        src={null}
        alt={alt}
        ratio="wide"
        className={cn("rounded-2xl", className)}
      />
    );
  }

  const current = images[Math.min(active, images.length - 1)];

  const go = (direction: -1 | 1) => {
    setActive((index) => (index + direction + images.length) % images.length);
  };

  return (
    <div className={cn("space-y-2", className)}>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Xem ảnh lớn"
        className="group relative block w-full overflow-hidden rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ImageWithFallback
          src={current?.url}
          alt={current?.alt ?? alt}
          ratio="wide"
          priority
          sizes="(max-width: 1024px) 100vw, 66vw"
          imageClassName="transition-transform duration-500 ease-out-expo group-hover:scale-[1.02]"
        />
      </button>

      {images.length > 1 && (
        <ul className="no-scrollbar flex gap-2 overflow-x-auto">
          {images.map((image, index) => (
            <li key={image.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setActive(index)}
                aria-label={`Xem ảnh ${index + 1}`}
                aria-current={index === active ? "true" : undefined}
                className={cn(
                  "relative overflow-hidden rounded-lg border-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  index === active ? "border-primary" : "border-transparent",
                )}
              >
                <ImageWithFallback
                  src={image.url}
                  alt={image.alt ?? alt}
                  ratio="square"
                  sizes="96px"
                  className="w-20"
                />
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog.Root open={open} onOpenChange={setOpen}>
        <Dialog.Portal>
          <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm" />
          <Dialog.Popup className="fixed inset-0 z-dialog flex flex-col outline-none">
            <div className="flex items-center justify-between p-4 text-white">
              <Dialog.Title className="text-sm font-medium">
                {alt} · {active + 1}/{images.length}
              </Dialog.Title>
              <Dialog.Close
                aria-label="Đóng ảnh"
                className="inline-flex size-9 items-center justify-center rounded-lg bg-white/10 transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <X className="size-5" aria-hidden />
              </Dialog.Close>
            </div>
            <div className="relative flex flex-1 items-center justify-center px-4 pb-6">
              {current?.url !== null && current?.url !== undefined && (
                <Image
                  src={current.url}
                  alt={current.alt ?? alt}
                  width={1600}
                  height={1200}
                  unoptimized
                  className="max-h-full w-auto max-w-full rounded-xl object-contain"
                />
              )}
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => go(-1)}
                    aria-label="Ảnh trước"
                    className="absolute left-4 inline-flex size-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <ChevronLeft className="size-6" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => go(1)}
                    aria-label="Ảnh sau"
                    className="absolute right-4 inline-flex size-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    <ChevronRight className="size-6" aria-hidden />
                  </button>
                </>
              )}
            </div>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
