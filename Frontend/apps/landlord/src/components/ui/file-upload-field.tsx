import { createUploadApi, type UploadPurpose, type UploadResult } from "@repo/api-client";
import { Button, Field, useImageCrop } from "@repo/ui";
import { FileText, Image as ImageIcon, Loader2, UploadCloud, X } from "lucide-react";
import {
  useId,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from "react";
import { api } from "../../lib/api";
import { cn } from "../../lib/cn";
import { getErrorMessage } from "../../lib/errors";

const uploadApi = createUploadApi(api);

export interface FileUploadFieldProps {
  label: ReactNode;
  purpose: UploadPurpose;
  value: UploadResult[];
  onChange: (value: UploadResult[]) => void;
  multiple?: boolean;
  accept?: string;
  maxFiles?: number;
  maxSizeMb?: number;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  optional?: boolean;
  disabled?: boolean;
  className?: string;
}

const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export function FileUploadField({
  label,
  purpose,
  value,
  onChange,
  multiple = false,
  accept,
  maxFiles: maxFilesProp,
  maxSizeMb = 10,
  hint,
  error,
  required = false,
  optional = false,
  disabled = false,
  className,
}: FileUploadFieldProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const { crop: cropImage, dialog: cropDialog } = useImageCrop();
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const limit = multiple ? (maxFilesProp ?? 5) : 1;
  const busy = disabled || uploading;
  const reachedLimit = value.length >= limit;
  const displayError = error ?? localError;

  const handleFiles = async (fileList: FileList | null) => {
    if (fileList === null || busy) return;
    const selected = Array.from(fileList);
    if (selected.length === 0) return;

    setLocalError(null);

    const remaining = limit - value.length;
    if (remaining <= 0) {
      setLocalError(
        multiple ? `Chỉ được tải lên tối đa ${limit} tệp.` : "Chỉ được tải lên 1 tệp.",
      );
      return;
    }

    const accepted = selected.slice(0, remaining);
    if (selected.length > remaining) {
      setLocalError(`Chỉ tải lên thêm ${remaining} tệp do giới hạn ${limit} tệp.`);
    }

    const maxBytes = maxSizeMb * 1024 * 1024;
    const oversized = accepted.find((file) => file.size > maxBytes);
    if (oversized !== undefined) {
      setLocalError(
        `Tệp "${oversized.name}" vượt quá dung lượng ${maxSizeMb} MB.`,
      );
      return;
    }

    setUploading(true);
    const uploaded: UploadResult[] = [];
    try {
      for (const file of accepted) {
        const cropped = await cropImage(file, purpose);
        if (cropped === null) break;
        try {
          uploaded.push(await uploadApi.upload(purpose, cropped));
        } catch (uploadError) {
          setLocalError(
            `Tải tệp "${file.name}" thất bại: ${getErrorMessage(
              uploadError,
              "Không thể tải tệp lên. Vui lòng thử lại.",
              "Không thể tải tệp lên vì phiên hoặc dữ liệu liên quan vừa thay đổi ở nơi khác. Vui lòng thử lại.",
            )}`,
          );
          break;
        }
      }
      if (uploaded.length > 0) {
        onChange(multiple ? [...value, ...uploaded] : uploaded.slice(-1));
      }
    } finally {
      setUploading(false);
      if (inputRef.current !== null) inputRef.current.value = "";
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    if (busy) return;
    void handleFiles(event.dataTransfer.files);
  };

  const openPicker = () => {
    if (!busy) inputRef.current?.click();
  };

  return (
    <>
      <Field
      id={inputId}
      label={label}
      hint={
        hint ??
        `Tối đa ${limit} tệp, mỗi tệp không quá ${maxSizeMb} MB.`
      }
      error={displayError ?? undefined}
      required={required}
      optional={optional}
      className={className}
    >
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!busy) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "rounded-xl border border-dashed p-3 transition-colors",
          dragging
            ? "border-primary bg-primary/5"
            : "border-border bg-muted/30",
          displayError ? "border-destructive/60" : undefined,
          busy ? "opacity-70" : undefined,
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={busy}
          required={required}
          aria-invalid={displayError ? true : undefined}
          aria-describedby={
            displayError ? `${inputId}-error` : `${inputId}-hint`
          }
          className="sr-only"
          onChange={(event) => {
            void handleFiles(event.target.files);
          }}
        />

        <div className="flex flex-col items-center gap-2 rounded-lg px-3 py-4 text-center">
          <span
            className="grid size-10 place-items-center rounded-full bg-card text-muted-foreground shadow-sm"
            aria-hidden
          >
            {uploading ? (
              <Loader2 className="size-5 animate-spin" strokeWidth={1.9} />
            ) : (
              <UploadCloud className="size-5" strokeWidth={1.8} />
            )}
          </span>
          <div className="text-sm text-muted-foreground">
            {uploading
              ? "Đang tải tệp lên..."
              : reachedLimit
                ? "Đã đủ số tệp cho phép"
                : "Kéo thả tệp vào đây hoặc"}
          </div>
          {!reachedLimit ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              loading={uploading}
              onClick={openPicker}
            >
              Chọn tệp
            </Button>
          ) : null}
        </div>

        {value.length > 0 ? (
          <ul className="mt-2 space-y-2">
            {value.map((item, index) => {
              const isImage = item.mimeType.startsWith("image/");
              return (
                <li
                  key={`${item.mediaId}-${index}`}
                  className="flex items-center gap-3 rounded-lg border border-border bg-card p-2"
                >
                  {isImage && item.url.trim() !== "" ? (
                    <img
                      src={item.url}
                      alt={`Tệp tải lên ${index + 1}`}
                      className="size-11 shrink-0 rounded-md object-cover"
                    />
                  ) : (
                    <span
                      className="grid size-11 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"
                      aria-hidden
                    >
                      {isImage ? (
                        <ImageIcon className="size-5" />
                      ) : (
                        <FileText className="size-5" />
                      )}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-foreground">
                      {isImage ? `Ảnh #${item.mediaId}` : `Tệp #${item.mediaId}.${item.format}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(item.bytes)}
                      {item.width !== null && item.height !== null
                        ? ` · ${item.width}×${item.height}`
                        : null}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Xóa tệp ${index + 1}`}
                    disabled={busy}
                    onClick={() => {
                      setLocalError(null);
                      onChange(value.filter((_, itemIndex) => itemIndex !== index));
                    }}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50"
                  >
                    <X className="size-4" strokeWidth={1.9} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
      </Field>
      {cropDialog}
    </>
  );
}


