import { useQuery } from "@tanstack/react-query";
import { ImageOff, Loader2 } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/cn";
import { fileApi } from "../../lib/account-api";
import { queryKeys } from "../../lib/query-keys";
import { ImageViewer } from "../ui/image-viewer";

export function useSignedMediaUrl(
  mediaId: number | null | undefined,
  enabled = true,
) {
  const valid = mediaId !== null && mediaId !== undefined && mediaId > 0;
  return useQuery({
    queryKey: queryKeys.signedFile(valid ? (mediaId as number) : 0),
    queryFn: () => fileApi.getSignedUrl(mediaId as number),
    enabled: enabled && valid,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export interface MediaThumbProps {
  mediaId: number | null | undefined;
  label: string;
  className?: string;
}

export function MediaThumb({ mediaId, label, className }: MediaThumbProps) {
  const [open, setOpen] = useState(false);
  const query = useSignedMediaUrl(mediaId);
  const url = query.data?.url;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (url !== undefined) setOpen(true);
        }}
        disabled={url === undefined}
        aria-label={`Xem ${label}`}
        className={cn(
          "group relative grid aspect-[3/2] w-full place-items-center overflow-hidden rounded-lg border border-border bg-muted/50 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring enabled:hover:border-primary/50",
          className,
        )}
      >
        {query.isLoading ? (
          <Loader2
            className="size-4 animate-spin text-muted-foreground"
            strokeWidth={1.9}
            aria-hidden
          />
        ) : url !== undefined ? (
          <img
            src={url}
            alt={label}
            className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <span className="flex flex-col items-center gap-1 text-muted-foreground">
            <ImageOff className="size-4" strokeWidth={1.8} aria-hidden />
            <span className="text-[10px]">Không có ảnh</span>
          </span>
        )}
      </button>

      {url !== undefined ? (
        <ImageViewer
          open={open}
          onOpenChange={setOpen}
          images={[{ url, alt: label, caption: label }]}
        />
      ) : null}
    </>
  );
}
