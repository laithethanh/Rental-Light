import type { UploadResult } from "@repo/api-client";
import { createUploadApi } from "@repo/api-client";
import { Button, useImageCrop } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import {
  ImagePlus,
  Loader2,
  Maximize2,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { api } from "../../lib/api";
import { fileApi } from "../../lib/account-api";
import { cn } from "../../lib/cn";
import { getErrorMessage } from "../../lib/errors";
import { ImageViewer } from "../ui/image-viewer";

const uploadApi = createUploadApi(api);
const MAX_BYTES = 10 * 1024 * 1024;

export interface SignedMediaImageProps {
  mediaId: number | null;
  alt: string;
  className?: string;
}

export function SignedMediaImage({ mediaId, alt, className }: SignedMediaImageProps) {
  const [viewerOpen, setViewerOpen] = useState(false);

  const signed = useQuery({
    queryKey: ["landlord", "me", "media-url", mediaId],
    queryFn: () => fileApi.getSignedUrl(mediaId as number),
    enabled: mediaId !== null,
    staleTime: 5 * 60_000,
  });

  if (mediaId === null) {
    return (
      <div
        className={cn(
          "grid place-items-center rounded-xl border border-dashed border-border bg-muted/30 text-xs text-muted-foreground",
          className,
        )}
      >
        Chưa có ảnh
      </div>
    );
  }

  if (signed.isLoading) {
    return (
      <div
        className={cn(
          "grid place-items-center rounded-xl bg-muted",
          className,
        )}
      >
        <Loader2 className="size-5 animate-spin text-muted-foreground" aria-hidden />
      </div>
    );
  }

  if (signed.data?.url === undefined) {
    return (
      <div
        title={getErrorMessage(
          signed.error,
          "Không tải được ảnh. Vui lòng thử lại.",
        )}
        className={cn(
          "flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-muted/30 px-2 text-center text-xs text-muted-foreground",
          className,
        )}
      >
        <span>Không tải được ảnh</span>
        <button
          type="button"
          onClick={() => void signed.refetch()}
          disabled={signed.isFetching}
          className="inline-flex items-center gap-1 font-medium text-primary hover:underline disabled:opacity-60"
        >
          {signed.isFetching ? (
            <Loader2 className="size-3.5 animate-spin" strokeWidth={1.9} aria-hidden />
          ) : (
            <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
          )}
          Thử lại
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        className={cn(
          "group relative overflow-hidden rounded-xl border border-border bg-muted",
          className,
        )}
      >
        <img src={signed.data.url} alt={alt} className="size-full object-cover" />
        <button
          type="button"
          onClick={() => setViewerOpen(true)}
          className="absolute inset-0 grid place-items-center bg-black/0 text-white opacity-0 outline-none transition-colors group-hover:bg-black/25 group-hover:opacity-100 focus-visible:bg-black/25 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          aria-label={`Xem ${alt}`}
        >
          <span className="grid size-9 place-items-center rounded-full bg-black/50">
            <Maximize2 className="size-4" strokeWidth={2} aria-hidden />
          </span>
        </button>
      </div>

      <ImageViewer
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        images={[{ url: signed.data.url, alt, caption: alt }]}
      />
    </>
  );
}

export interface IdentityImageSlotProps {
  label: string;
  mediaId: number | null;
  uploaded?: UploadResult | null;
  onUploaded: (result: UploadResult) => void;
  onRemoveUploaded?: () => void;
  disabled?: boolean;
  invalid?: boolean;
  hint?: string;
}

export function IdentityImageSlot({
  label,
  mediaId,
  uploaded = null,
  onUploaded,
  onRemoveUploaded,
  disabled = false,
  invalid = false,
  hint,
}: IdentityImageSlotProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { crop: cropImage, dialog: cropDialog } = useImageCrop();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);

  const signed = useQuery({
    queryKey: ["landlord", "me", "media-url", mediaId],
    queryFn: () => fileApi.getSignedUrl(mediaId as number),
    enabled: mediaId !== null && uploaded === null,
    staleTime: 5 * 60_000,
  });

  const previewUrl = uploaded?.url ?? signed.data?.url ?? null;
  const busy = disabled || uploading;

  useEffect(() => {
    setBroken(false);
  }, [previewUrl]);

  const pick = () => {
    if (!busy) inputRef.current?.click();
  };

  const handleFile = async (file: File | undefined) => {
    if (file === undefined || busy) return;
    setError(null);

    if (!file.type.startsWith("image/")) {
      setError("Vui lòng chọn tệp ảnh (JPG, PNG hoặc WEBP).");
      return;
    }

    if (file.size > MAX_BYTES) {
      setError("Ảnh không được vượt quá 10 MB.");
      return;
    }

    setUploading(true);
    try {
      const cropped = await cropImage(file, "kyc");
      if (cropped === null) return;
      const result = await uploadApi.upload("kyc", cropped);
      setBroken(false);
      onUploaded(result);
    } catch (uploadError) {
      setError(
        getErrorMessage(
          uploadError,
          "Tải ảnh thất bại, vui lòng thử lại.",
          "Tải ảnh thất bại vì hồ sơ định danh vừa thay đổi ở nơi khác. Vui lòng tải lại trang và thử lại.",
        ),
      );
    } finally {
      setUploading(false);
      if (inputRef.current !== null) inputRef.current.value = "";
    }
  };

  const showPreview = previewUrl !== null && previewUrl !== "" && !broken;

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-medium text-foreground">
          {label}
        </label>
        {uploaded !== null && onRemoveUploaded !== undefined ? (
          <button
            type="button"
            disabled={busy}
            onClick={onRemoveUploaded}
            className="rounded-sm text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          >
            Hoàn tác
          </button>
        ) : null}
      </div>

      <div
        className={cn(
          "group relative aspect-[8/5] overflow-hidden rounded-xl border-2 border-dashed bg-muted/30 transition-colors",
          invalid
            ? "border-destructive/60"
            : showPreview
              ? "border-border"
              : "border-border hover:border-primary/60",
          busy && "opacity-80",
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={busy}
          aria-invalid={invalid || undefined}
          onChange={(event) => {
            void handleFile(event.target.files?.[0]);
          }}
        />

        {showPreview ? (
          <>
            <img
              src={previewUrl}
              alt={label}
              onError={() => setBroken(true)}
              className="size-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/70 to-transparent p-2">
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Maximize2 className="size-3.5" aria-hidden />}
                onClick={() => setViewerOpen(true)}
              >
                Xem
              </Button>
              {!disabled ? (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={uploading}
                  leftIcon={<RefreshCw className="size-3.5" aria-hidden />}
                  onClick={pick}
                >
                  Đổi ảnh
                </Button>
              ) : null}
            </div>
          </>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={pick}
            className="flex size-full flex-col items-center justify-center gap-1.5 px-4 text-center outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            {uploading ? (
              <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
            ) : signed.isLoading ? (
              <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden />
            ) : (
              <span className="grid size-10 place-items-center rounded-full bg-card text-muted-foreground shadow-sm">
                {mediaId !== null ? (
                  <ImagePlus className="size-5" aria-hidden />
                ) : (
                  <UploadCloud className="size-5" aria-hidden />
                )}
              </span>
            )}
            <span className="text-sm font-medium text-foreground">
              {uploading
                ? "Đang tải ảnh lên..."
                : mediaId !== null
                  ? "Không xem được ảnh"
                  : "Tải ảnh lên"}
            </span>
            <span className="text-xs text-muted-foreground">
              {mediaId !== null ? "Chọn ảnh khác để thay thế" : "JPG, PNG, WEBP · tối đa 10 MB"}
            </span>
          </button>
        )}

        {uploading && showPreview ? (
          <div className="absolute inset-0 grid place-items-center bg-background/60">
            <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
          </div>
        ) : null}
      </div>

      {error !== null ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : hint !== undefined ? (
        <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
          <ShieldCheck className="mt-px size-3.5 shrink-0" strokeWidth={1.9} aria-hidden />
          <span>{hint}</span>
        </p>
      ) : null}

      <ImageViewer
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        images={showPreview ? [{ url: previewUrl, alt: label, caption: label }] : []}
      />
      {cropDialog}
    </div>
  );
}
