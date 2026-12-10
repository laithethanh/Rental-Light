"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import { useEffect } from "react";
import { cn } from "@/lib/utils";

export interface LightboxImage {
  id: number;
  url: string | null;
  alt?: string;
}

interface GalleryLightboxProps {
  images: LightboxImage[];
  alt: string;
  index: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onIndexChange: (index: number) => void;
}

export function GalleryLightbox({
  images,
  alt,
  index,
  open,
  onOpenChange,
  onIndexChange,
}: GalleryLightboxProps) {
  const total = images.length;
  const current = total > 0 ? images[Math.min(index, total - 1)] : undefined;

  useEffect(() => {
    if (!open || total <= 1) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onIndexChange((index - 1 + total) % total);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onIndexChange((index + 1) % total);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [index, onIndexChange, open, total]);

  if (total === 0) {
    return null;
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm" />
        <Dialog.Popup className="fixed inset-0 z-dialog flex flex-col outline-none">
          <div className="flex items-center justify-between gap-4 p-4 text-white">
            <Dialog.Title className="truncate text-sm font-medium">
              {alt}
              <span className="ml-2 tabular-nums opacity-70">
                {index + 1}/{total}
              </span>
            </Dialog.Title>
            <Dialog.Close
              aria-label="Đóng ảnh"
              className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-white/10 transition-colors hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="size-5" aria-hidden />
            </Dialog.Close>
          </div>

          <div className="relative flex flex-1 items-center justify-center px-4 pb-6">
            {current?.url !== null && current?.url !== undefined ? (
              <Image
                key={current.id}
                src={current.url}
                alt={current.alt ?? alt}
                width={1600}
                height={1200}
                unoptimized
                className="max-h-full w-auto max-w-full rounded-xl object-contain"
              />
            ) : (
              <p className="text-sm text-white/70">Ảnh không khả dụng</p>
            )}

            {total > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => onIndexChange((index - 1 + total) % total)}
                  aria-label="Ảnh trước"
                  className="absolute left-4 inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ChevronLeft className="size-6" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={() => onIndexChange((index + 1) % total)}
                  aria-label="Ảnh sau"
                  className="absolute right-4 inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <ChevronRight className="size-6" aria-hidden />
                </button>
              </>
            )}
          </div>

          {total > 1 && (
            <ul className="no-scrollbar flex justify-center gap-2 overflow-x-auto px-4 pb-5">
              {images.map((image, thumbIndex) => (
                <li key={image.id} className="shrink-0">
                  <button
                    type="button"
                    onClick={() => onIndexChange(thumbIndex)}
                    aria-label={`Xem ảnh ${thumbIndex + 1}`}
                    aria-current={thumbIndex === index ? "true" : undefined}
                    className={cn(
                      "relative size-12 overflow-hidden rounded-md border-2 bg-white/10 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white",
                      thumbIndex === index
                        ? "border-white opacity-100"
                        : "border-transparent opacity-60 hover:opacity-100",
                    )}
                  >
                    {image.url !== null && (
                      <Image
                        src={image.url}
                        alt=""
                        fill
                        sizes="48px"
                        unoptimized
                        className="object-cover"
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
