import {
  getUploadImageSpec,
  type UploadImageSpec,
  type UploadPurpose,
} from "@repo/api-client";
import { Loader2, RotateCcw } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { Button } from "./button";
import { Modal } from "./modal";

const CROP_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

interface Size {
  width: number;
  height: number;
}

interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

interface CropRequest {
  id: number;
  file: File;
  spec: UploadImageSpec;
  resolve: (file: File | null) => void;
}

interface DragState {
  mode: "move" | "resize";
  pointerId: number;
  startClientX: number;
  startClientY: number;
  startCrop: CropRect;
  handle?: ResizeHandle;
}

const RESIZE_HANDLES: {
  key: ResizeHandle;
  label: string;
  className: string;
}[] = [
  {
    key: "nw",
    label: "Kéo góc trên trái",
    className: "-top-2.5 -left-2.5 rounded-tl-sm border-t-[3px] border-l-[3px] cursor-nwse-resize",
  },
  {
    key: "n",
    label: "Kéo cạnh trên",
    className: "-top-2 left-1/2 h-2 w-8 -translate-x-1/2 rounded-full bg-white cursor-ns-resize",
  },
  {
    key: "ne",
    label: "Kéo góc trên phải",
    className: "-top-2.5 -right-2.5 rounded-tr-sm border-t-[3px] border-r-[3px] cursor-nesw-resize",
  },
  {
    key: "e",
    label: "Kéo cạnh phải",
    className: "top-1/2 -right-2 h-8 w-2 -translate-y-1/2 rounded-full bg-white cursor-ew-resize",
  },
  {
    key: "se",
    label: "Kéo góc dưới phải",
    className: "-right-2.5 -bottom-2.5 rounded-br-sm border-r-[3px] border-b-[3px] cursor-nwse-resize",
  },
  {
    key: "s",
    label: "Kéo cạnh dưới",
    className: "-bottom-2 left-1/2 h-2 w-8 -translate-x-1/2 rounded-full bg-white cursor-ns-resize",
  },
  {
    key: "sw",
    label: "Kéo góc dưới trái",
    className: "-bottom-2.5 -left-2.5 rounded-bl-sm border-b-[3px] border-l-[3px] cursor-nesw-resize",
  },
  {
    key: "w",
    label: "Kéo cạnh trái",
    className: "top-1/2 -left-2 h-8 w-2 -translate-y-1/2 rounded-full bg-white cursor-ew-resize",
  },
];

function initialCropFor(size: Size, spec: UploadImageSpec): CropRect {
  const ratio = spec.aspectWidth / spec.aspectHeight;
  let width = size.width;
  let height = width / ratio;

  if (height > size.height) {
    height = size.height;
    width = height * ratio;
  }

  return {
    x: (size.width - width) / 2,
    y: (size.height - height) / 2,
    width,
    height,
  };
}

function outputSizeFor(crop: CropRect, spec: UploadImageSpec): Size {
  const ratio = spec.aspectWidth / spec.aspectHeight;
  const longSide = Math.max(crop.width, crop.height);
  const factor = Math.min(1, spec.maxEdge / longSide);

  if (crop.width >= crop.height) {
    const width = Math.max(1, Math.round(crop.width * factor));
    return { width, height: Math.max(1, Math.round(width / ratio)) };
  }

  const height = Math.max(1, Math.round(crop.height * factor));
  return { height, width: Math.max(1, Math.round(height * ratio)) };
}

function resizeCrop(
  start: CropRect,
  handle: ResizeHandle,
  pointerX: number,
  pointerY: number,
  image: Size,
  ratio: number,
  minWidth: number,
): CropRect {
  const left = handle.includes("w");
  const right = handle.includes("e");
  const top = handle.includes("n");
  const bottom = handle.includes("s");

  const anchorX = right
    ? start.x
    : left
      ? start.x + start.width
      : start.x + start.width / 2;
  const anchorY = bottom
    ? start.y
    : top
      ? start.y + start.height
      : start.y + start.height / 2;

  const availableX = right
    ? image.width - anchorX
    : left
      ? anchorX
      : 2 * Math.min(anchorX, image.width - anchorX);
  const availableY = bottom
    ? image.height - anchorY
    : top
      ? anchorY
      : 2 * Math.min(anchorY, image.height - anchorY);

  const rawWidth = left || right ? Math.abs(pointerX - anchorX) : 0;
  const rawHeight = top || bottom ? Math.abs(pointerY - anchorY) : 0;

  let width: number;
  if (rawWidth > 0 && rawHeight > 0) {
    width = Math.max(rawWidth, rawHeight * ratio);
  } else if (rawWidth > 0) {
    width = rawWidth;
  } else {
    width = rawHeight * ratio;
  }

  const maxWidth = Math.max(0, Math.min(availableX, availableY * ratio));
  const minAllowed = Math.min(minWidth, maxWidth);
  width = Math.min(Math.max(width, minAllowed), maxWidth);
  const height = width / ratio;

  let x: number;
  if (right) x = anchorX;
  else if (left) x = anchorX - width;
  else x = anchorX - width / 2;

  let y: number;
  if (bottom) y = anchorY;
  else if (top) y = anchorY - height;
  else y = anchorY - height / 2;

  return {
    x: Math.min(Math.max(x, 0), Math.max(0, image.width - width)),
    y: Math.min(Math.max(y, 0), Math.max(0, image.height - height)),
    width,
    height,
  };
}

export interface ImageCropDialogProps {
  file: File;
  spec: UploadImageSpec;
  onCancel: () => void;
  onConfirm: (file: File) => void;
}

export function ImageCropDialog({
  file,
  spec,
  onCancel,
  onConfirm,
}: ImageCropDialogProps) {
  const imageWrapRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const cropBoxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [natural, setNatural] = useState<Size | null>(null);
  const [display, setDisplay] = useState<Size>({ width: 0, height: 0 });
  const [crop, setCrop] = useState<CropRect | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const ratio = spec.aspectWidth / spec.aspectHeight;

  useEffect(() => {
    setNatural(null);
    setCrop(null);
    setLoadError(false);
    setExportError(null);

    const url = URL.createObjectURL(file);
    setImageUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    const node = imageWrapRef.current;
    if (node === null) return;

    const measure = () => {
      const rect = node.getBoundingClientRect();
      setDisplay((previous) =>
        previous.width === rect.width && previous.height === rect.height
          ? previous
          : { width: rect.width, height: rect.height },
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [imageUrl]);

  const displayScale =
    natural !== null && display.width > 0 ? display.width / natural.width : 1;
  const ready =
    natural !== null && crop !== null && display.width > 0 && display.height > 0 && !loadError;
  const output = crop === null ? null : outputSizeFor(crop, spec);

  const resetCrop = () => {
    if (natural === null) return;
    setCrop(initialCropFor(natural, spec));
  };

  const startMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!ready || exporting || crop === null) return;
    event.preventDefault();
    cropBoxRef.current?.setPointerCapture(event.pointerId);
    dragRef.current = {
      mode: "move",
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startCrop: crop,
    };
  };

  const startResize = (
    event: ReactPointerEvent<HTMLButtonElement>,
    handle: ResizeHandle,
  ) => {
    event.preventDefault();
    event.stopPropagation();

    if (!ready || exporting || crop === null) return;
    cropBoxRef.current?.setPointerCapture(event.pointerId);
    dragRef.current = {
      mode: "resize",
      handle,
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startCrop: crop,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== event.pointerId) return;
    if (natural === null) return;

    if (drag.mode === "move") {
      const dx = (event.clientX - drag.startClientX) / displayScale;
      const dy = (event.clientY - drag.startClientY) / displayScale;
      const maxX = Math.max(0, natural.width - drag.startCrop.width);
      const maxY = Math.max(0, natural.height - drag.startCrop.height);

      setCrop({
        ...drag.startCrop,
        x: Math.min(Math.max(drag.startCrop.x + dx, 0), maxX),
        y: Math.min(Math.max(drag.startCrop.y + dy, 0), maxY),
      });
      return;
    }

    const rect = imageWrapRef.current?.getBoundingClientRect();
    if (rect === undefined || rect.width === 0) return;

    const pointerX = (event.clientX - rect.left) / displayScale;
    const pointerY = (event.clientY - rect.top) / displayScale;
    const minWidth = Math.min(
      Math.max(24 / displayScale, 1),
      natural.width,
      natural.height * ratio,
    );

    setCrop(
      resizeCrop(
        drag.startCrop,
        drag.handle ?? "se",
        pointerX,
        pointerY,
        natural,
        ratio,
        minWidth,
      ),
    );
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (drag === null || drag.pointerId !== event.pointerId) return;

    dragRef.current = null;
    if (cropBoxRef.current?.hasPointerCapture(event.pointerId) === true) {
      cropBoxRef.current.releasePointerCapture(event.pointerId);
    }
  };

  const handleConfirm = async () => {
    const image = imageRef.current;
    if (!ready || exporting || image === null || natural === null || crop === null) {
      return;
    }

    setExportError(null);
    setExporting(true);

    try {
      const sourceX = Math.min(Math.max(crop.x, 0), Math.max(0, natural.width - crop.width));
      const sourceY = Math.min(Math.max(crop.y, 0), Math.max(0, natural.height - crop.height));
      const size = outputSizeFor(crop, spec);

      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;

      const context = canvas.getContext("2d");
      if (context === null) {
        setExportError("Trình duyệt không hỗ trợ xử lý ảnh. Vui lòng thử lại.");
        setExporting(false);
        return;
      }

      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(
        image,
        sourceX,
        sourceY,
        crop.width,
        crop.height,
        0,
        0,
        size.width,
        size.height,
      );

      const outputType =
        file.type === "image/png"
          ? "image/png"
          : file.type === "image/webp"
            ? "image/webp"
            : "image/jpeg";

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, outputType, outputType === "image/png" ? undefined : 0.9);
      });

      if (blob === null) {
        setExportError("Không thể tạo ảnh sau khi cắt. Vui lòng thử lại.");
        setExporting(false);
        return;
      }

      const actualType =
        blob.type === "image/png" ||
        blob.type === "image/webp" ||
        blob.type === "image/jpeg"
          ? blob.type
          : outputType;
      const extension =
        actualType === "image/png"
          ? "png"
          : actualType === "image/webp"
            ? "webp"
            : "jpg";
      const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
      const outputFile = new File([blob], `${baseName}-crop.${extension}`, {
        type: actualType,
        lastModified: Date.now(),
      });

      onConfirm(outputFile);
    } catch {
      setExportError("Không thể xử lý ảnh. Vui lòng thử lại.");
      setExporting(false);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next && !exporting) onCancel();
      }}
      size="xl"
      title={`Chọn vùng hiển thị ${spec.label}`}
      description={`Kéo khung cắt để chọn vùng ảnh. Kéo các điểm ở góc hoặc cạnh để thay đổi kích thước; khung luôn giữ tỉ lệ ${spec.aspectWidth}:${spec.aspectHeight}.`}
      closeOnBackdrop={!exporting}
      footer={
        <>
          <Button variant="outline" onClick={onCancel} disabled={exporting}>
            Hủy
          </Button>
          <Button
            onClick={() => {
              void handleConfirm();
            }}
            loading={exporting}
            disabled={!ready || exporting}
          >
            Áp dụng
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="relative flex min-h-[240px] items-center justify-center overflow-hidden rounded-xl bg-slate-950/95 p-3 sm:p-5">
          {imageUrl !== null ? (
            <div
              ref={imageWrapRef}
              className="relative inline-block max-h-[50dvh] max-w-full"
            >
              <img
                ref={imageRef}
                src={imageUrl}
                alt={`Ảnh ${spec.label}`}
                draggable={false}
                onLoad={(event) => {
                  const element = event.currentTarget;
                  if (element.naturalWidth === 0 || element.naturalHeight === 0) {
                    setLoadError(true);
                    return;
                  }

                  const size = {
                    width: element.naturalWidth,
                    height: element.naturalHeight,
                  };
                  setNatural(size);
                  setCrop(initialCropFor(size, spec));
                }}
                onError={() => setLoadError(true)}
                className="block max-h-[50dvh] max-w-full select-none"
              />

              {ready && crop !== null ? (
                <div
                  ref={cropBoxRef}
                  className="absolute touch-none border-2 border-white"
                  style={{
                    left: crop.x * displayScale,
                    top: crop.y * displayScale,
                    width: crop.width * displayScale,
                    height: crop.height * displayScale,
                    boxShadow: "0 0 0 9999px rgba(2, 6, 23, 0.62)",
                    cursor: exporting ? "default" : "move",
                  }}
                  onPointerDown={startMove}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                >
                  <div className="pointer-events-none absolute inset-0">
                    <div className="absolute inset-y-0 left-1/3 w-px bg-white/30" />
                    <div className="absolute inset-y-0 left-2/3 w-px bg-white/30" />
                    <div className="absolute inset-x-0 top-1/3 h-px bg-white/30" />
                    <div className="absolute inset-x-0 top-2/3 h-px bg-white/30" />
                  </div>

                  {RESIZE_HANDLES.map((handle) => (
                    <button
                      key={handle.key}
                      type="button"
                      aria-label={handle.label}
                      disabled={exporting}
                      onPointerDown={(event) => startResize(event, handle.key)}
                      className={cn(
                        "absolute z-10 size-5 touch-none border-white bg-transparent p-0",
                        handle.className,
                      )}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {!ready && !loadError ? (
            <div className="pointer-events-none absolute inset-0 grid place-items-center text-white">
              <Loader2 className="size-6 animate-spin" aria-hidden />
            </div>
          ) : null}

          {loadError ? (
            <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-white">
              Không thể đọc ảnh này. Hãy chọn ảnh PNG, JPG hoặc WEBP khác.
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Kéo khung để di chuyển, kéo điểm ở góc hoặc cạnh để thay đổi kích thước.
          </p>
          <span className="ml-auto rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
            Tỉ lệ {spec.aspectWidth}:{spec.aspectHeight}
          </span>
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            {output === null ? "—" : `${output.width} × ${output.height}px`}
          </span>
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<RotateCcw className="size-3.5" aria-hidden />}
            disabled={!ready || exporting}
            onClick={resetCrop}
          >
            Đặt lại
          </Button>
        </div>

        {exportError !== null ? (
          <p role="alert" className="text-xs font-medium text-destructive">
            {exportError}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

export interface UseImageCropResult {
  crop: (file: File, purpose: UploadPurpose) => Promise<File | null>;
  dialog: ReactNode;
}

export function useImageCrop(): UseImageCropResult {
  const nextIdRef = useRef(1);
  const requestRef = useRef<CropRequest | null>(null);
  const [request, setRequest] = useState<CropRequest | null>(null);

  const finish = useCallback((result: File | null) => {
    const current = requestRef.current;
    if (current === null) return;

    requestRef.current = null;
    setRequest(null);
    current.resolve(result);
  }, []);

  useEffect(() => {
    return () => {
      const current = requestRef.current;
      if (current !== null) {
        requestRef.current = null;
        current.resolve(null);
      }
    };
  }, []);

  const crop = useCallback(
    (file: File, purpose: UploadPurpose): Promise<File | null> => {
      const spec = getUploadImageSpec(purpose);
      if (spec === null || !CROP_MIME_TYPES.has(file.type)) {
        return Promise.resolve(file);
      }

      return new Promise<File | null>((resolve) => {
        const previous = requestRef.current;
        if (previous !== null) {
          requestRef.current = null;
          previous.resolve(null);
        }

        const next: CropRequest = {
          id: nextIdRef.current,
          file,
          spec,
          resolve,
        };
        nextIdRef.current += 1;
        requestRef.current = next;
        setRequest(next);
      });
    },
    [],
  );

  const dialog =
    request === null ? null : (
      <ImageCropDialog
        key={request.id}
        file={request.file}
        spec={request.spec}
        onCancel={() => finish(null)}
        onConfirm={(file) => finish(file)}
      />
    );

  return { crop, dialog };
}
