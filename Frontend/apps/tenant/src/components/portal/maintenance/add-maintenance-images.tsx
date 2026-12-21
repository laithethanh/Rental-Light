"use client";

import { ImagePlus, Loader2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getActionErrorMessage } from "@/lib/errors";
import { useImageCrop } from "@repo/ui";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { uploadApi } from "@/lib/api-domains";
import {
  ImageUploadGrid,
  type UploadGridItem,
} from "./image-upload-grid";
import { useAddMaintenanceImages } from "./mutations";

const MAX_BYTES = 5 * 1024 * 1024;

const createId = (): string => {
  const cryptoObject = (globalThis as { crypto?: { randomUUID?: () => string } })
    .crypto;

  return cryptoObject?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
};

interface AddMaintenanceImagesProps {
  requestId: number;
  maxSlots: number;
}

export function AddMaintenanceImages({
  requestId,
  maxSlots,
}: AddMaintenanceImagesProps) {
  const { toast } = useToast();
  const mutation = useAddMaintenanceImages(requestId);
  const { crop: cropImage, dialog: cropDialog } = useImageCrop();
  const [items, setItems] = useState<UploadGridItem[]>([]);

  const max = Math.max(0, Math.min(10, maxSlots));

  const itemsRef = useRef<UploadGridItem[]>([]);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);

  useEffect(() => {
    return () => {
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const uploadOne = useCallback(async (id: string, file: File) => {
    setItems((previous) =>
      previous.map((item) =>
        item.id === id
          ? { ...item, status: "uploading", error: undefined }
          : item,
      ),
    );

    try {
      const result = await uploadApi.upload("maintenance", file);

      setItems((previous) =>
        previous.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "done",
                mediaId: result.mediaId,
                error: undefined,
              }
            : item,
        ),
      );
    } catch (error) {
      setItems((previous) =>
        previous.map((item) =>
          item.id === id
            ? {
                ...item,
                status: "error",
                error: getActionErrorMessage(error, "Không tải được ảnh", "tệp ảnh"),
              }
            : item,
        ),
      );
    }
  }, []);

  const handleFiles = useCallback(
    async (files: File[]) => {
      const remaining = max - itemsRef.current.length;

      if (remaining <= 0) {
        toast({
          title: "Đã đủ số ảnh",
          description: "Yêu cầu này đã đạt số ảnh tối đa cho phép.",
          variant: "error",
        });
        return;
      }

      const accepted: { id: string; file: File }[] = [];
      let skipped = 0;

      for (const file of files) {
        if (accepted.length >= remaining) {
          skipped += 1;
          continue;
        }

        if (!file.type.startsWith("image/") || file.size > MAX_BYTES) {
          skipped += 1;
          continue;
        }

        accepted.push({ id: createId(), file });
      }

      if (skipped > 0) {
        toast({
          title: "Một số ảnh không hợp lệ",
          description: "Chỉ nhận ảnh PNG/JPG/WEBP tối đa 5MB mỗi ảnh.",
          variant: "error",
        });
      }

      if (accepted.length === 0) {
        return;
      }

      const cropped: { id: string; file: File }[] = [];
      for (const { id, file } of accepted) {
        const result = await cropImage(file, "maintenance");
        if (result === null) break;
        cropped.push({ id, file: result });
      }

      if (cropped.length === 0) {
        return;
      }

      const newItems: UploadGridItem[] = cropped.map(({ id, file }) => ({
        id,
        file,
        previewUrl: URL.createObjectURL(file),
        status: "uploading",
      }));

      setItems((previous) => [...previous, ...newItems]);
      cropped.forEach(({ id, file }) => {
        void uploadOne(id, file);
      });
    },
    [cropImage, max, toast, uploadOne],
  );

  const handleRemove = useCallback((id: string) => {
    setItems((previous) => {
      const target = previous.find((item) => item.id === id);

      if (target !== undefined) {
        URL.revokeObjectURL(target.previewUrl);
      }

      return previous.filter((item) => item.id !== id);
    });
  }, []);

  const handleRetry = useCallback(
    (id: string) => {
      const target = itemsRef.current.find((item) => item.id === id);

      if (target !== undefined) {
        void uploadOne(id, target.file);
      }
    },
    [uploadOne],
  );

  const uploading = items.some((item) => item.status === "uploading");
  const failedCount = items.filter((item) => item.status === "error").length;

  const readyMediaIds = useMemo(
    () =>
      items
        .filter((item) => item.status === "done" && item.mediaId !== undefined)
        .map((item) => item.mediaId as number),
    [items],
  );

  if (max <= 0) {
    return null;
  }

  const handleSave = async () => {
    if (readyMediaIds.length === 0 || uploading || failedCount > 0) {
      return;
    }

    try {
      await mutation.mutateAsync(readyMediaIds);
      itemsRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      setItems([]);
      toast({
        title: "Đã thêm ảnh",
        description: "Ảnh đính kèm đã được bổ sung vào yêu cầu.",
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Không thêm được ảnh",
        description: getActionErrorMessage(
          error,
          "Không thể thêm ảnh vào yêu cầu",
          "yêu cầu sự cố",
        ),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-3">
      <ImageUploadGrid
        id="maintenance-add-images"
        items={items}
        max={max}
        disabled={mutation.isPending}
        onFiles={(files) => {
          void handleFiles(files);
        }}
        onRemove={handleRemove}
        onRetry={handleRetry}
      />

      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          size="sm"
          className="h-9 gap-1.5"
          onClick={() => {
            void handleSave();
          }}
          disabled={
            readyMediaIds.length === 0 ||
            uploading ||
            failedCount > 0 ||
            mutation.isPending
          }
        >
          {mutation.isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <ImagePlus className="size-4" aria-hidden />
          )}
          Lưu ảnh
        </Button>
      </div>
      {cropDialog}
    </div>
  );
}
