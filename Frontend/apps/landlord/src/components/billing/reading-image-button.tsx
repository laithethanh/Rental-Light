import { createUploadApi } from "@repo/api-client";
import { toast } from "@repo/ui";
import { ImagePlus, Loader2, X } from "lucide-react";
import { useRef, useState } from "react";
import { api } from "../../lib/api";
import { getErrorMessage } from "../../lib/errors";
import { useSignedFileUrl } from "../../hooks/use-signed-file";
import { ImageViewer } from "../ui/image-viewer";

const uploadApi = createUploadApi(api);

export interface ReadingImageButtonProps {
  mediaId: number | null;
  onChange: (mediaId: number | null) => void;
  disabled?: boolean;
}

export function ReadingImageButton({
  mediaId,
  onChange,
  disabled = false,
}: ReadingImageButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  const { data: signed } = useSignedFileUrl(mediaId);

  const handleFile = async (file: File | undefined) => {
    if (file === undefined || disabled || uploading) return;

    setUploading(true);
    try {
      const result = await uploadApi.upload("meter_reading", file);
      onChange(result.mediaId);
    } catch (error) {
      toast.error(
        getErrorMessage(
          error,
          "Không thể tải ảnh chỉ số lên. Vui lòng thử lại.",
          "Không thể tải ảnh chỉ số lên vì dữ liệu liên quan vừa thay đổi ở nơi khác. Vui lòng thử lại.",
        ),
      );
    } finally {
      setUploading(false);
      if (inputRef.current !== null) inputRef.current.value = "";
    }
  };

  return (
    <div className="flex items-center gap-1">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={disabled || uploading}
        onChange={(event) => {
          void handleFile(event.target.files?.[0]);
        }}
      />

      {mediaId !== null ? (
        <div className="group relative">
          <button
            type="button"
            onClick={() => {
              if (signed?.url !== undefined && signed.url.trim() !== "") {
                setViewerOpen(true);
              } else {
                toast.info("Chưa có ảnh chỉ số để xem.");
              }
            }}
            className="block size-9 overflow-hidden rounded-lg border border-border outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Xem ảnh chỉ số"
          >
            {signed?.url !== undefined && signed.url.trim() !== "" ? (
              <img
                src={signed.url}
                alt="Ảnh chỉ số"
                className="size-full object-cover"
              />
            ) : (
              <span className="grid size-full place-items-center bg-muted text-muted-foreground">
                <ImagePlus className="size-4" strokeWidth={1.8} aria-hidden />
              </span>
            )}
          </button>
          {!disabled ? (
            <button
              type="button"
              aria-label="Xóa ảnh chỉ số"
              onClick={() => onChange(null)}
              className="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-destructive text-white shadow-sm"
            >
              <X className="size-2.5" strokeWidth={3} aria-hidden />
            </button>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
          aria-label="Đính ảnh chỉ số"
          className="grid size-9 place-items-center rounded-lg border border-dashed border-border text-muted-foreground transition-colors outline-none hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
        >
          {uploading ? (
            <Loader2 className="size-4 animate-spin" strokeWidth={1.9} aria-hidden />
          ) : (
            <ImagePlus className="size-4" strokeWidth={1.8} aria-hidden />
          )}
        </button>
      )}

      <ImageViewer
        open={viewerOpen}
        onOpenChange={setViewerOpen}
        images={
          signed?.url !== undefined
            ? [{ url: signed.url, caption: "Ảnh chụp chỉ số" }]
            : []
        }
      />
    </div>
  );
}
