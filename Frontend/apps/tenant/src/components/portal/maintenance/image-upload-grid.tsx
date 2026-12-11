"use client";

import {
  ImagePlus,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import {
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from "react";
import { cn } from "@/lib/utils";

export interface UploadGridItem {
  id: string;
  file: File;
  previewUrl: string;
  status: "uploading" | "done" | "error";
  mediaId?: number;
  error?: string;
}

interface ImageUploadGridProps {
  id: string;
  items: UploadGridItem[];
  max?: number;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
}

export function ImageUploadGrid({
  id,
  items,
  max = 10,
  disabled = false,
  onFiles,
  onRemove,
  onRetry,
}: ImageUploadGridProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const canAdd = items.length < max && !disabled;

  const openPicker = () => {
    if (canAdd) {
      inputRef.current?.click();
    }
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    event.target.value = "";

    if (files !== null && files.length > 0) {
      onFiles(Array.from(files));
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);

    if (!canAdd) {
      return;
    }

    const files = Array.from(event.dataTransfer.files);

    if (files.length > 0) {
      onFiles(files);
    }
  };

  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <p id={`${id}-label`} className="text-sm font-medium text-foreground">
          Ảnh đính kèm
        </p>
        <span className="text-xs tabular-nums text-muted-foreground">
          {items.length}/{max}
        </span>
      </div>

      <div
        onDragOver={(event) => {
          if (!canAdd) {
            return;
          }

          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        role="group"
        aria-labelledby={`${id}-label`}
        className={cn(
          "rounded-xl border border-dashed p-2 transition-colors",
          dragActive
            ? "border-primary bg-secondary/50"
            : "border-border bg-surface-sunken",
        )}
      >
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5">
          {items.map((item) => (
            <li
              key={item.id}
              className="group/thumb relative aspect-square overflow-hidden rounded-lg border border-border bg-muted"
            >
              <div
                role="img"
                aria-label={`Ảnh đính kèm ${item.file.name}`}
                className="size-full bg-cover bg-center"
                style={{ backgroundImage: `url(${item.previewUrl})` }}
              />

              {item.status === "uploading" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/55 text-white">
                  <Loader2 className="size-5 animate-spin" aria-hidden />
                  <span className="text-[10px] font-medium">Đang tải…</span>
                </div>
              )}

              {item.status === "error" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-status-red-bg/90 p-1 text-center text-status-red-fg">
                  <span className="text-[10px] font-semibold leading-tight">
                    Tải lên lỗi
                  </span>
                  <button
                    type="button"
                    onClick={() => onRetry(item.id)}
                    disabled={disabled}
                    aria-label={`Thử tải lại ảnh ${item.file.name}`}
                    className="inline-flex items-center gap-1 rounded-md bg-surface-raised px-1.5 py-0.5 text-[10px] font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                  >
                    <RotateCcw className="size-3" aria-hidden />
                    Thử lại
                  </button>
                </div>
              )}

              {item.status === "done" && (
                <span
                  className="absolute bottom-1 left-1 size-2 rounded-full bg-status-green-fg ring-2 ring-surface-raised"
                  aria-label="Đã tải lên"
                />
              )}

              <button
                type="button"
                onClick={() => onRemove(item.id)}
                disabled={disabled}
                aria-label={`Xoá ảnh ${item.file.name}`}
                className="absolute right-1 top-1 inline-flex size-6 items-center justify-center rounded-md bg-surface-overlay/80 text-white opacity-100 transition-opacity hover:bg-surface-overlay focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:opacity-0 sm:group-hover/thumb:opacity-100 disabled:opacity-0"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}

          {canAdd && (
            <li className="aspect-square">
              <button
                type="button"
                onClick={openPicker}
                aria-labelledby={`${id}-label`}
                className="flex size-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-surface-raised text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ImagePlus className="size-5" aria-hidden />
                <span className="text-[11px] font-medium">Thêm ảnh</span>
              </button>
            </li>
          )}
        </ul>
      </div>

      <p className="mt-1.5 text-xs text-muted-foreground">
        Kéo-thả hoặc chọn từ máy · PNG, JPG, WEBP · tối đa 5MB mỗi ảnh, {max} ảnh.
      </p>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        multiple
        className="sr-only"
        onChange={handleChange}
        disabled={!canAdd}
      />
    </div>
  );
}
