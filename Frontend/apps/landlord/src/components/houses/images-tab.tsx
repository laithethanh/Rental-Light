import type { UploadResult } from "@repo/api-client";
import type { HouseImage } from "@repo/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, ConfirmDialog, EmptyState, toast } from "@repo/ui";
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useMemo, useState } from "react";
import { getErrorMessage, refreshOnConflict } from "../../lib/errors";
import { landlordPropertyApi } from "../../lib/landlord-property-api";
import { queryKeys } from "../../lib/query-keys";
import { FileUploadField } from "../ui/file-upload-field";
import { ErrorBlock, LoadingBlock } from "../ui/states";

const EMPTY_IMAGES: HouseImage[] = [];

export interface ImagesTabProps {
  houseId: number;
  canManage: boolean;
  locked: boolean;
}

export function ImagesTab({ houseId, canManage, locked }: ImagesTabProps) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<UploadResult[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<HouseImage | null>(null);

  const houseQuery = useQuery({
    queryKey: queryKeys.house(houseId),
    queryFn: () => landlordPropertyApi.getHouse(houseId),
    staleTime: 15_000,
  });

  const images = houseQuery.data?.images ?? EMPTY_IMAGES;
  const sorted = useMemo(
    () =>
      [...images].sort((a, b) => {
        if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
        return a.sortOrder - b.sortOrder;
      }),
    [images],
  );

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.house(houseId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.houses() });
  };

  const attachMutation = useMutation({
    mutationFn: async (uploads: UploadResult[]) => {
      const startOrder = images.length;
      for (const [index, upload] of uploads.entries()) {
        await landlordPropertyApi.addHouseImage(houseId, {
          mediaId: upload.mediaId,
          isPrimary: images.length === 0 && index === 0,
          sortOrder: startOrder + index,
        });
      }
    },
    onSuccess: async () => {
      toast.success("Đã thêm ảnh nhà.");
      setPending([]);
      await invalidate();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      toast.error(
        getErrorMessage(
          error,
          "Không thể thêm ảnh vào nhà. Vui lòng thử lại.",
          "Không thể thêm ảnh vào nhà vì danh sách ảnh vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  const primaryMutation = useMutation({
    mutationFn: (imageId: number) =>
      landlordPropertyApi.setHousePrimaryImage(houseId, imageId),
    onSuccess: async () => {
      toast.success("Đã đặt ảnh bìa.");
      await invalidate();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      toast.error(
        getErrorMessage(
          error,
          "Không thể đặt ảnh bìa. Vui lòng thử lại.",
          "Không thể đặt ảnh bìa vì danh sách ảnh nhà vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  const reorderMutation = useMutation({
    mutationFn: async ({
      current,
      neighbor,
    }: {
      current: HouseImage;
      neighbor: HouseImage;
    }) => {
      await landlordPropertyApi.updateHouseImage(houseId, current.id, {
        sortOrder: neighbor.sortOrder,
      });
      await landlordPropertyApi.updateHouseImage(houseId, neighbor.id, {
        sortOrder: current.sortOrder,
      });
    },
    onSuccess: invalidate,
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      toast.error(
        getErrorMessage(
          error,
          "Không thể đổi thứ tự ảnh. Vui lòng thử lại.",
          "Không thể đổi thứ tự ảnh vì danh sách ảnh nhà vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (imageId: number) =>
      landlordPropertyApi.deleteHouseImage(houseId, imageId),
    onSuccess: async () => {
      toast.success("Đã xóa ảnh.");
      setDeleteTarget(null);
      await invalidate();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      toast.error(
        getErrorMessage(
          error,
          "Không thể xóa ảnh nhà. Vui lòng thử lại.",
          "Không thể xóa ảnh nhà vì danh sách ảnh vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  const canWrite = canManage && !locked;
  const busy =
    primaryMutation.isPending ||
    reorderMutation.isPending ||
    deleteMutation.isPending;

  const move = (index: number, direction: -1 | 1) => {
    const current = sorted[index];
    const neighbor = sorted[index + direction];
    if (current === undefined || neighbor === undefined) return;
    reorderMutation.mutate({ current, neighbor });
  };

  if (houseQuery.isLoading) {
    return <LoadingBlock label="Đang tải ảnh nhà..." rows={3} />;
  }

  if (houseQuery.isError) {
    return (
      <ErrorBlock
        error={houseQuery.error}
        title="Không tải được hình ảnh của nhà"
        onRetry={() => void houseQuery.refetch()}
        retrying={houseQuery.isFetching}
      />
    );
  }

  return (
    <div className="space-y-4">
      <section className="surface-panel p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Ảnh nhà trọ
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Ảnh bìa là ảnh đầu tiên người thuê nhìn thấy. Kéo thứ tự bằng nút
              lên/xuống.
            </p>
          </div>
          <span className="text-xs text-muted-foreground tabular-nums">
            {images.length} ảnh
          </span>
        </div>

        {locked ? (
          <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            Gói quản lý đang bị khóa nên không thể thay đổi ảnh.
          </p>
        ) : null}

        {sorted.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              icon={<ImageIcon className="size-5" strokeWidth={1.7} aria-hidden />}
              title="Chưa có ảnh nào"
              description="Chụp toàn cảnh nhà với ánh sáng tốt, thêm 3–5 ảnh để tăng độ tin cậy."
            />
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {sorted.map((image, index) => (
              <div
                key={image.id}
                className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-muted"
              >
                {image.url !== null ? (
                  <img
                    src={image.url}
                    alt=""
                    loading="lazy"
                    className="size-full object-cover"
                  />
                ) : (
                  <span className="grid size-full place-items-center text-muted-foreground">
                    <ImageIcon className="size-5" strokeWidth={1.6} aria-hidden />
                  </span>
                )}

                {image.isPrimary ? (
                  <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                    <Star className="size-2.5" strokeWidth={2.2} aria-hidden />
                    Ảnh bìa
                  </span>
                ) : null}

                {canWrite ? (
                  <div className="absolute inset-x-1.5 bottom-1.5 flex items-center gap-1">
                    {!image.isPrimary ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => primaryMutation.mutate(image.id)}
                        className="inline-flex h-6 items-center rounded-md bg-black/60 px-1.5 text-[10px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-50"
                      >
                        Đặt bìa
                      </button>
                    ) : null}
                    <span className="ml-auto flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={index === 0 || busy}
                        onClick={() => move(index, -1)}
                        className="inline-flex size-6 items-center justify-center rounded-md bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-35"
                        aria-label="Đưa ảnh lên trước"
                      >
                        <ArrowUp className="size-3" strokeWidth={2.2} aria-hidden />
                      </button>
                      <button
                        type="button"
                        disabled={index === sorted.length - 1 || busy}
                        onClick={() => move(index, 1)}
                        className="inline-flex size-6 items-center justify-center rounded-md bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-black/80 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-35"
                        aria-label="Đưa ảnh xuống sau"
                      >
                        <ArrowDown className="size-3" strokeWidth={2.2} aria-hidden />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setDeleteTarget(image)}
                        className="inline-flex size-6 items-center justify-center rounded-md bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-destructive focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-50"
                        aria-label="Xóa ảnh"
                      >
                        <Trash2 className="size-3" strokeWidth={2.2} aria-hidden />
                      </button>
                    </span>
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {canWrite ? (
          <div className="mt-4 space-y-2 border-t border-border pt-4">
            <FileUploadField
              label="Thêm ảnh nhà"
              purpose="house"
              multiple
              maxFiles={10}
              accept="image/*"
              value={pending}
              onChange={setPending}
              hint="JPG/PNG, tối đa 10MB mỗi ảnh. Ảnh đầu tiên có thể đặt làm ảnh bìa."
            />
            {pending.length > 0 ? (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  loading={attachMutation.isPending}
                  leftIcon={<UploadCloud className="size-3.5" strokeWidth={2} aria-hidden />}
                  onClick={() => attachMutation.mutate(pending)}
                >
                  Lưu {pending.length} ảnh
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setPending([])}
                  disabled={attachMutation.isPending}
                >
                  Bỏ chọn
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Xóa ảnh này?"
        description="Ảnh sẽ bị gỡ khỏi nhà và không còn hiển thị trong tin đăng."
        confirmLabel="Xóa ảnh"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget !== null) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
