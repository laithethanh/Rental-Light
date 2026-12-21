import { createUploadApi } from "@repo/api-client";
import { Button, IconButton, useImageCrop } from "@repo/ui";
import {
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Star,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { getErrorMessage } from "../../lib/errors";
import { LISTING_IMAGE_MAX, LISTING_IMAGE_MAX_BYTES } from "./listing-utils";

export interface ListingImageItem {
  id: string;
  mediaId: number;
  url: string;
}

export interface ListingImageManagerProps {
  value: readonly ListingImageItem[];
  onChange: (next: ListingImageItem[]) => void;
  onUploadingChange?: (uploading: boolean) => void;
  disabled?: boolean;
  error?: string;
}

export function ListingImageManager({
  value,
  onChange,
  onUploadingChange,
  disabled = false,
  error,
}: ListingImageManagerProps) {
  const uploadApi = useMemo(() => createUploadApi(api), []);
  const inputRef = useRef<HTMLInputElement>(null);
  const { crop: cropImage, dialog: cropDialog } = useImageCrop();
  const [uploadingCount, setUploadingCount] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    onUploadingChange?.(uploadingCount > 0);
  }, [uploadingCount, onUploadingChange]);

  const uploading = uploadingCount > 0;
  const remaining = Math.max(0, LISTING_IMAGE_MAX - value.length - uploadingCount);

  const setPrimary = (index: number) => {
    if (index <= 0 || index >= value.length) return;
    const next = [...value];
    const [item] = next.splice(index, 1);
    if (item === undefined) return;
    next.unshift(item);
    onChange(next);
  };

  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    const [item] = next.splice(index, 1);
    if (item === undefined) return;
    next.splice(target, 0, item);
    onChange(next);
  };

  const remove = (index: number) => {
    onChange(value.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleFiles = async (files: FileList | null) => {
    if (files === null || files.length === 0) return;
    setUploadError(null);

    const incoming = Array.from(files);
    if (remaining <= 0) {
      setUploadError(`Chỉ được tải lên tối đa ${LISTING_IMAGE_MAX} ảnh.`);
      return;
    }

    const accepted = incoming.slice(0, remaining);
    if (accepted.length < incoming.length) {
      setUploadError(
        `Chỉ còn chỗ cho ${remaining} ảnh. Một số ảnh đã bị bỏ qua.`,
      );
    }

    const invalidType = accepted.find(
      (file) => !file.type.startsWith("image/"),
    );
    if (invalidType !== undefined) {
      setUploadError(`"${invalidType.name}" không phải là tệp ảnh hợp lệ.`);
      return;
    }

    const tooLarge = accepted.find(
      (file) => file.size > LISTING_IMAGE_MAX_BYTES,
    );
    if (tooLarge !== undefined) {
      setUploadError(
        `"${tooLarge.name}" vượt quá dung lượng ${LISTING_IMAGE_MAX_BYTES / (1024 * 1024)}MB.`,
      );
      return;
    }

    const cropped: { file: File; originalName: string }[] = [];
    for (const file of accepted) {
      const result = await cropImage(file, "listing");
      if (result === null) break;
      cropped.push({ file: result, originalName: file.name });
    }

    if (cropped.length === 0) return;

    setUploadingCount((count) => count + cropped.length);

    const uploaded: ListingImageItem[] = [];
    for (const { file, originalName } of cropped) {
      try {
        const result = await uploadApi.upload("listing", file);
        uploaded.push({
          id: `media-${result.mediaId}`,
          mediaId: result.mediaId,
          url: result.url,
        });
      } catch (error) {
        setUploadError(
          getErrorMessage(
            error,
            `Không thể tải lên "${originalName}". Vui lòng thử lại.`,
            `Không thể tải lên "${originalName}" vì tin đăng hoặc dữ liệu liên quan vừa thay đổi ở nơi khác. Vui lòng tải lại trang và thử lại.`,
          ),
        );
      } finally {
        setUploadingCount((count) => Math.max(0, count - 1));
      }
    }

    if (uploaded.length > 0) {
      onChange([...value, ...uploaded]);
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {value.map((item, index) => (
          <div
            key={item.id}
            className={cn(
              "group relative aspect-[4/3] overflow-hidden rounded-xl border bg-muted",
              index === 0 ? "border-primary" : "border-border",
            )}
          >
            <img
              src={item.url}
              alt={`Ảnh tin đăng ${index + 1}`}
              className="h-full w-full object-cover"
            />
            {index === 0 ? (
              <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground shadow-sm">
                <Star className="size-3 fill-current" aria-hidden />
                Ảnh chính
              </span>
            ) : null}
            <div className="absolute top-2 right-2">
              <IconButton
                type="button"
                label={`Xóa ảnh ${index + 1}`}
                variant="ghost"
                size="sm"
                disabled={disabled || uploading}
                onClick={() => remove(index)}
                className="bg-background/85 text-destructive backdrop-blur hover:bg-background"
              >
                <Trash2 className="size-3.5" strokeWidth={2} aria-hidden />
              </IconButton>
            </div>
            <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-1 bg-gradient-to-t from-black/70 to-transparent p-1.5">
              <div className="flex items-center gap-1">
                <IconButton
                  type="button"
                  label="Di chuyển ảnh sang trái"
                  variant="ghost"
                  size="sm"
                  disabled={disabled || uploading || index === 0}
                  onClick={() => move(index, -1)}
                  className="text-white hover:bg-white/20 disabled:opacity-40"
                >
                  <ChevronLeft className="size-3.5" strokeWidth={2.2} aria-hidden />
                </IconButton>
                <IconButton
                  type="button"
                  label="Di chuyển ảnh sang phải"
                  variant="ghost"
                  size="sm"
                  disabled={disabled || uploading || index === value.length - 1}
                  onClick={() => move(index, 1)}
                  className="text-white hover:bg-white/20 disabled:opacity-40"
                >
                  <ChevronRight className="size-3.5" strokeWidth={2.2} aria-hidden />
                </IconButton>
              </div>
              {index !== 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={disabled || uploading}
                  onClick={() => setPrimary(index)}
                  className="h-7 px-2 text-[11px] text-white hover:bg-white/20"
                >
                  Đặt chính
                </Button>
              ) : null}
            </div>
          </div>
        ))}

        {Array.from({ length: uploadingCount }, (_, index) => (
          <div
            key={`uploading-${index}`}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-muted/40 text-xs text-muted-foreground"
          >
            <Loader2 className="size-5 animate-spin" strokeWidth={1.9} aria-hidden />
            Đang tải ảnh...
          </div>
        ))}

        {remaining > 0 ? (
          <button
            type="button"
            disabled={disabled || uploading}
            onClick={() => inputRef.current?.click()}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-muted/30 px-3 text-center text-xs font-medium text-muted-foreground transition-colors outline-none hover:border-primary/50 hover:bg-primary/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
          >
            <ImagePlus className="size-5" strokeWidth={1.8} aria-hidden />
            <span>Thêm ảnh</span>
            <span className="text-[11px] font-normal">
              {value.length}/{LISTING_IMAGE_MAX}
            </span>
          </button>
        ) : null}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        aria-label="Chọn ảnh tin đăng"
        disabled={disabled || uploading}
        onChange={(event) => {
          const files = event.target.files;
          void handleFiles(files);
          event.target.value = "";
        }}
      />

      <p className="text-xs leading-relaxed text-muted-foreground">
        Tối đa {LISTING_IMAGE_MAX} ảnh, mỗi ảnh không quá{" "}
        {LISTING_IMAGE_MAX_BYTES / (1024 * 1024)}MB. Ảnh đầu tiên là ảnh chính;
        dùng nút mũi tên để sắp xếp thứ tự hiển thị.
      </p>

      {error !== undefined && error !== "" ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
      {uploadError !== null ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {uploadError}
        </p>
      ) : null}
      {cropDialog}
    </div>
  );
}
