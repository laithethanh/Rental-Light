import { ChevronLeft, ChevronRight, ImageOff, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../../lib/cn";

export interface ImageViewerItem {
  url: string;
  alt?: string;
  caption?: string;
}

export interface ImageViewerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  images: readonly ImageViewerItem[];
  initialIndex?: number;
  index?: number;
  onIndexChange?: (index: number) => void;
}

export function ImageViewer({
  open,
  onOpenChange,
  images,
  initialIndex = 0,
  index: controlledIndex,
  onIndexChange,
}: ImageViewerProps) {
  const count = images.length;
  const clamp = useCallback(
    (value: number) => {
      if (count === 0) return 0;
      return Math.min(Math.max(0, value), count - 1);
    },
    [count],
  );
  const [internalIndex, setInternalIndex] = useState(() => clamp(initialIndex));
  const activeIndex = clamp(controlledIndex ?? internalIndex);
  const closeRef = useRef<HTMLButtonElement>(null);

  const goTo = useCallback(
    (next: number) => {
      if (count === 0) return;
      const normalized = ((next % count) + count) % count;
      if (controlledIndex === undefined) setInternalIndex(normalized);
      onIndexChange?.(normalized);
    },
    [count, controlledIndex, onIndexChange],
  );

  useEffect(() => {
    if (!open) return;
    if (controlledIndex === undefined) {
      setInternalIndex(clamp(initialIndex));
    }
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open, clamp, initialIndex, controlledIndex]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onOpenChange(false);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goTo(activeIndex + 1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goTo(activeIndex - 1);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onOpenChange, goTo, activeIndex]);

  if (!open || typeof document === "undefined") return null;

  const current = count === 0 ? undefined : images[activeIndex];

  return createPortal(
    <div
      className="fixed inset-0 z-[150] flex flex-col bg-black/92 text-white backdrop-blur-sm animate-console-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Xem ảnh"
      onClick={(event) => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <div className="flex shrink-0 items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <p className="text-sm font-medium text-white/80 tabular-nums">
          {count > 1 ? `${activeIndex + 1} / ${count}` : "Ảnh"}
        </p>
        <button
          ref={closeRef}
          type="button"
          aria-label="Đóng xem ảnh"
          onClick={() => onOpenChange(false)}
          className="inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/70"
        >
          <X className="size-5" strokeWidth={2} aria-hidden />
        </button>
      </div>

      <div
        className="relative flex min-h-0 flex-1 items-center justify-center px-3 pb-2 sm:px-16"
        onClick={(event) => {
          if (event.target === event.currentTarget) onOpenChange(false);
        }}
      >
        {count === 0 ? (
          <div className="flex flex-col items-center gap-2 text-center text-white/70">
            <ImageOff className="size-10" aria-hidden />
            <p className="text-sm">Chưa có ảnh để xem.</p>
          </div>
        ) : current !== undefined ? (
          <figure className="flex max-h-full min-h-0 max-w-full flex-col items-center gap-3">
            {current.url.trim() !== "" ? (
              <img
                src={current.url}
                alt={current.alt ?? current.caption ?? "Ảnh"}
                className="max-h-[76dvh] max-w-full rounded-lg object-contain shadow-2xl"
              />
            ) : (
              <div className="grid size-40 place-items-center rounded-xl bg-white/10 text-white/60">
                <ImageOff className="size-10" aria-hidden />
              </div>
            )}
            {current.caption !== undefined && current.caption.trim() !== "" ? (
              <figcaption className="max-w-2xl text-center text-sm text-white/75">
                {current.caption}
              </figcaption>
            ) : null}
          </figure>
        ) : null}

        {count > 1 ? (
          <>
            <button
              type="button"
              aria-label="Ảnh trước"
              onClick={() => goTo(activeIndex - 1)}
              className="absolute left-2 inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/70 sm:left-4"
            >
              <ChevronLeft className="size-5" strokeWidth={2} aria-hidden />
            </button>
            <button
              type="button"
              aria-label="Ảnh sau"
              onClick={() => goTo(activeIndex + 1)}
              className="absolute right-2 inline-flex size-10 items-center justify-center rounded-full bg-white/10 text-white transition-colors outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/70 sm:right-4"
            >
              <ChevronRight className="size-5" strokeWidth={2} aria-hidden />
            </button>
          </>
        ) : null}
      </div>

      {count > 1 ? (
        <div className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-4 no-scrollbar sm:justify-center sm:px-6">
          {images.map((image, thumbIndex) => (
            <button
              key={`${image.url}-${thumbIndex}`}
              type="button"
              aria-label={`Xem ảnh ${thumbIndex + 1}`}
              aria-current={thumbIndex === activeIndex ? "true" : undefined}
              onClick={() => goTo(thumbIndex)}
              className={cn(
                "size-14 shrink-0 overflow-hidden rounded-lg border-2 transition-opacity outline-none focus-visible:ring-2 focus-visible:ring-white/70",
                thumbIndex === activeIndex
                  ? "border-white opacity-100"
                  : "border-transparent opacity-50 hover:opacity-85",
              )}
            >
              <img
                src={image.url}
                alt={image.alt ?? `Ảnh thu nhỏ ${thumbIndex + 1}`}
                className="size-full object-cover"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
