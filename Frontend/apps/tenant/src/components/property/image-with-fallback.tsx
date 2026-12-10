"use client";

import Image from "next/image";
import { ImageOff } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

type Ratio = "video" | "square" | "room" | "wide";

const RATIO_CLASS: Record<Ratio, string> = {
  video: "aspect-video",
  square: "aspect-square",
  room: "aspect-[4/3]",
  wide: "aspect-[16/10]",
};

interface ImageWithFallbackProps {
  src: string | null | undefined;
  alt: string;
  ratio?: Ratio;
  sizes?: string;
  priority?: boolean;
  className?: string;
  imageClassName?: string;
}

interface ImageLayerProps {
  src: string;
  alt: string;
  sizes: string;
  priority: boolean;
  imageClassName?: string;
}

function ImageLayer({
  src,
  alt,
  sizes,
  priority,
  imageClassName,
}: ImageLayerProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <Fallback alt={alt} />;
  }

  return (
    <>
      {!loaded && (
        <div className="absolute inset-0 animate-pulse bg-muted" aria-hidden />
      )}
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={cn(
          "object-cover transition-opacity duration-300 ease-out-expo",
          loaded ? "opacity-100" : "opacity-0",
          imageClassName,
        )}
      />
    </>
  );
}

function Fallback({ alt }: { alt: string }) {
  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-muted-foreground"
      role="img"
      aria-label={alt}
    >
      <ImageOff className="size-7 opacity-60" aria-hidden />
      <span className="text-xs">Chưa có ảnh</span>
    </div>
  );
}

export function ImageWithFallback({
  src,
  alt,
  ratio = "room",
  sizes = "(max-width: 768px) 100vw, 33vw",
  priority = false,
  className,
  imageClassName,
}: ImageWithFallbackProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-surface-sunken",
        RATIO_CLASS[ratio],
        className,
      )}
    >
      {typeof src === "string" && src !== "" ? (
        <ImageLayer
          key={src}
          src={src}
          alt={alt}
          sizes={sizes}
          priority={priority}
          imageClassName={imageClassName}
        />
      ) : (
        <Fallback alt={alt} />
      )}
    </div>
  );
}
