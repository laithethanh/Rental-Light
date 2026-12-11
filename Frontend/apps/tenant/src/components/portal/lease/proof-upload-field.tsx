"use client";

import { ImageUp, Trash2, UploadCloud } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import { cn } from "@/lib/utils";

const MAX_BYTES = 5 * 1024 * 1024;

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

interface ProofUploadFieldProps {
  id: string;
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
}

export function ProofUploadField({
  id,
  file,
  onChange,
  disabled = false,
}: ProofUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    return () => {
      if (previewRef.current !== null) {
        URL.revokeObjectURL(previewRef.current);
        previewRef.current = null;
      }
    };
  }, []);

  const applyFile = (next: File | null) => {
    if (previewRef.current !== null) {
      URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
    }

    if (next === null) {
      setPreviewUrl(null);
      onChange(null);
      return;
    }

    const url = URL.createObjectURL(next);
    previewRef.current = url;
    setPreviewUrl(url);
    onChange(next);
  };

  const openPicker = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    event.target.value = "";

    if (selected === null) {
      return;
    }

    if (!selected.type.startsWith("image/")) {
      setError("Vui lòng chọn tệp ảnh (PNG, JPG hoặc WEBP).");
      return;
    }

    if (selected.size > MAX_BYTES) {
      setError("Ảnh chứng từ tối đa 5MB.");
      return;
    }

    setError(undefined);
    applyFile(selected);
  };

  return (
    <div>
      <p id={`${id}-label`} className="mb-1.5 text-sm font-medium text-foreground">
        Ảnh chứng từ chuyển khoản{" "}
        <span className="text-destructive">*</span>
      </p>

      {file === null || previewUrl === null ? (
        <button
          type="button"
          onClick={openPicker}
          disabled={disabled}
          aria-labelledby={`${id}-label`}
          className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-border bg-surface-sunken px-4 py-6 text-center transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <UploadCloud className="size-5" aria-hidden />
          </span>
          <span className="text-sm font-semibold text-foreground">
            Tải ảnh chứng từ
          </span>
          <span className="text-xs text-muted-foreground">
            PNG, JPG hoặc WEBP · tối đa 5MB
          </span>
        </button>
      ) : (
        <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-raised p-3">
          <div
            role="img"
            aria-label="Ảnh chứng từ đã chọn"
            className="size-14 shrink-0 rounded-lg border border-border bg-muted bg-cover bg-center"
            style={{ backgroundImage: `url(${previewUrl})` }}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-foreground">
              {file.name}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatFileSize(file.size)}
            </p>
            <button
              type="button"
              onClick={openPicker}
              disabled={disabled}
              className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary transition-colors hover:underline disabled:opacity-60"
            >
              <ImageUp className="size-3.5" aria-hidden />
              Chọn ảnh khác
            </button>
          </div>
          <button
            type="button"
            onClick={() => applyFile(null)}
            disabled={disabled}
            aria-label="Xoá ảnh chứng từ"
            className={cn(
              "inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-status-red-bg hover:text-status-red-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
            )}
          >
            <Trash2 className="size-4" aria-hidden />
          </button>
        </div>
      )}

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        onChange={handleChange}
        disabled={disabled}
      />

      {error !== undefined && (
        <p role="alert" className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
