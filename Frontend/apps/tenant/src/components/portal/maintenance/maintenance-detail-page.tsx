"use client";

import {
  Ban,
  CalendarClock,
  ImageOff,
  MapPin,
  MessageSquare,
  RefreshCw,
  Wrench,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { toApiError, getApiErrorMessage } from "@repo/api-client";
import type { MaintenanceImage } from "@repo/types";
import { EmptyState } from "@/components/data/empty-state";
import { Money } from "@/components/data/money";
import { StatusBadge } from "@/components/data/status-badge";
import { Timeline } from "@/components/data/timeline";
import { Alert } from "@/components/feedback/alert";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import {
  GalleryLightbox,
  type LightboxImage,
} from "@/components/property/detail/gallery-lightbox";
import { useSession } from "@/hooks/use-session";
import { formatDateTime } from "@/lib/format";
import { getActionErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";
import { MaintenanceCommentForm } from "./maintenance-comment-form";
import { AddMaintenanceImages } from "./add-maintenance-images";
import {
  useAddMaintenanceComment,
  useCancelMaintenance,
} from "./mutations";
import { useMaintenanceDetail } from "./queries";
import { buildMaintenanceTimeline } from "./timeline";

export function MaintenanceDetailPage({ requestId }: { requestId: number }) {
  const validId = Number.isFinite(requestId) ? requestId : null;
  const query = useMaintenanceDetail(validId);
  const { user } = useSession();
  const { toast } = useToast();
  const cancelMutation = useCancelMaintenance(validId ?? 0);
  const commentMutation = useAddMaintenanceComment(
    validId ?? 0,
    user === null ? null : { id: user.id, fullName: user.fullName },
  );

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);

  if (validId === null) {
    return <MissingState />;
  }

  if (query.isPending) {
    return <DetailSkeleton />;
  }

  if (query.isError) {
    if (toApiError(query.error).status === 404) {
      return <MissingState />;
    }

    return (
      <div className="space-y-5">
        <HeaderSkeletonBreadcrumb />
        <Alert variant="destructive" title="Không tải được sự cố">
          <p>{getApiErrorMessage(query.error)}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void query.refetch();
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </Alert>
      </div>
    );
  }

  const request = query.data;
  const canCancel =
    request.status === "open" || request.status === "assigned";
  const canAddImages =
    (request.status === "open" ||
      request.status === "assigned" ||
      request.status === "processing") &&
    request.images.length < 10;
  const timeline = buildMaintenanceTimeline(request);
  const lightboxImages: LightboxImage[] = request.images.flatMap(
    (image, index) =>
      image.url === null
        ? []
        : [
            {
              id: image.id,
              url: image.url,
              alt: `Ảnh sự cố ${index + 1}`,
            },
          ],
  );
  const hasCost =
    request.estimatedCost !== null || request.actualCost !== null;

  const handleCancel = async () => {
    try {
      await cancelMutation.mutateAsync();
      setConfirmOpen(false);
      toast({
        title: "Đã huỷ yêu cầu",
        description: "Yêu cầu sự cố đã được huỷ thành công.",
        variant: "success",
      });
    } catch (error) {
      toast({
        title: "Không huỷ được yêu cầu",
        description: getActionErrorMessage(
          error,
          "Không thể huỷ yêu cầu sự cố",
          "yêu cầu sự cố",
        ),
        variant: "error",
      });
    }
  };

  const handleComment = async (message: string) => {
    try {
      await commentMutation.mutateAsync(message);
    } catch (error) {
      toast({
        title: "Không gửi được bình luận",
        description: getActionErrorMessage(
          error,
          "Không thể gửi bình luận",
          "yêu cầu sự cố",
        ),
        variant: "error",
      });
      throw error;
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Sự cố", href: "/tai-khoan/su-co" },
              { label: `#${request.id}` },
            ]}
          />
        }
        title={request.title}
        description={`Phòng ${request.roomNumber} · ${request.houseName}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="maintenance" status={request.status} withDot />
            {canCancel && (
              <Button
                variant="destructive"
                size="lg"
                className="h-9 gap-1.5"
                onClick={() => setConfirmOpen(true)}
              >
                <Ban className="size-4" aria-hidden />
                Huỷ yêu cầu
              </Button>
            )}
          </div>
        }
      />

      {request.status === "rejected" &&
        request.rejectReason !== null &&
        request.rejectReason.trim() !== "" && (
          <Alert variant="destructive" title="Yêu cầu bị từ chối">
            {request.rejectReason}
          </Alert>
        )}

      {request.status === "fixed" && (
        <Alert variant="success" title="Đã sửa xong">
          Sự cố đã được xử lý
          {request.resolvedAt === null
            ? "."
            : ` lúc ${formatDateTime(request.resolvedAt)}.`}
        </Alert>
      )}

      {request.status === "canceled" && (
        <Alert variant="info" title="Yêu cầu đã huỷ">
          Bạn đã huỷ yêu cầu này. Nếu sự cố vẫn còn, bạn có thể báo lại.
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="space-y-4">
          <SectionCard title="Thông tin sự cố">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4 shrink-0" aria-hidden />
                Phòng {request.roomNumber} · {request.houseName}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="text-muted-foreground">Ưu tiên</span>
                <StatusBadge
                  domain="maintenance_priority"
                  status={request.priority}
                />
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-4 shrink-0" aria-hidden />
                Gửi lúc {formatDateTime(request.createdAt)}
              </span>
            </div>

            <div className="mt-4 rounded-xl bg-surface-sunken p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Mô tả
              </p>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm text-foreground">
                {request.description === null ||
                request.description.trim() === ""
                  ? "Không có mô tả chi tiết."
                  : request.description}
              </p>
            </div>

            {hasCost && (
              <div className="mt-3 rounded-xl border border-border p-3.5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Chi phí
                </p>
                <dl className="mt-2 grid grid-cols-2 gap-3 text-sm">
                  {request.estimatedCost !== null && (
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Dự kiến
                      </dt>
                      <dd className="font-semibold text-foreground">
                        <Money value={request.estimatedCost} />
                      </dd>
                    </div>
                  )}
                  {request.actualCost !== null && (
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Thực tế
                      </dt>
                      <dd className="font-semibold text-foreground">
                        <Money value={request.actualCost} />
                      </dd>
                    </div>
                  )}
                </dl>
                {request.chargeBillId !== null && (
                  <Link
                    href={`/tai-khoan/hoa-don/${request.chargeBillId}`}
                    className="mt-2 inline-flex text-xs font-semibold text-primary underline-offset-4 hover:underline"
                  >
                    Xem hóa đơn chi phí
                  </Link>
                )}
              </div>
            )}
          </SectionCard>

          {(request.images.length > 0 || canAddImages) && (
            <SectionCard title={`Ảnh đính kèm (${request.images.length})`}>
              {request.images.length > 0 ? (
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {request.images.map((image, index) => (
                    <li key={image.id}>
                      <MaintenanceImageTile
                        image={image}
                        index={index}
                        onOpen={() => {
                          const target = lightboxImages.findIndex(
                            (item) => item.id === image.id,
                          );

                          if (target >= 0) {
                            setLightboxIndex(target);
                            setLightboxOpen(true);
                          }
                        }}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Chưa có ảnh đính kèm. Bạn có thể thêm ảnh mô tả sự cố.
                </p>
              )}

              {canAddImages && (
                <div
                  className={
                    request.images.length > 0
                      ? "mt-4 border-t border-border pt-4"
                      : "mt-4"
                  }
                >
                  <AddMaintenanceImages
                    requestId={request.id}
                    maxSlots={10 - request.images.length}
                  />
                </div>
              )}
            </SectionCard>
          )}

          <SectionCard title="Tiến độ xử lý">
            <Timeline items={timeline} />
          </SectionCard>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24">
          <SectionCard
            title="Trao đổi"
            icon={<MessageSquare className="size-4" aria-hidden />}
            badge={
              request.comments.length > 0 ? (
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground">
                  {request.comments.length}
                </span>
              ) : undefined
            }
          >
            {request.comments.length === 0 ? (
              <p className="rounded-xl bg-surface-sunken px-3.5 py-4 text-center text-sm text-muted-foreground">
                Chưa có bình luận. Hãy trao đổi để thống nhất thời gian sửa
                chữa.
              </p>
            ) : (
              <ul className="max-h-[26rem] space-y-3 overflow-y-auto pr-1">
                {request.comments.map((comment) => {
                  const mine = user !== null && user.id === comment.userId;

                  return (
                    <li
                      key={comment.id}
                      className={cn("flex flex-col gap-1", mine && "items-end")}
                    >
                      <p className="text-xs font-semibold text-muted-foreground">
                        {mine ? "Bạn" : comment.author.fullName}
                      </p>
                      <div
                        className={cn(
                          "max-w-[92%] rounded-2xl px-3.5 py-2.5 text-sm",
                          mine
                            ? "rounded-tr-sm bg-primary text-primary-foreground"
                            : "rounded-tl-sm bg-muted text-foreground",
                        )}
                      >
                        <p className="whitespace-pre-wrap break-words">
                          {comment.message}
                        </p>
                      </div>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDateTime(comment.createdAt)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}

            <div className="mt-4 border-t border-border pt-4">
              <MaintenanceCommentForm
                pending={commentMutation.isPending}
                onSubmit={handleComment}
              />
            </div>
          </SectionCard>
        </aside>
      </div>

      <GalleryLightbox
        images={lightboxImages}
        alt={request.title}
        index={lightboxIndex}
        open={lightboxOpen}
        onOpenChange={setLightboxOpen}
        onIndexChange={setLightboxIndex}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Huỷ yêu cầu sự cố?"
        description="Yêu cầu đã huỷ sẽ không thể khôi phục. Nếu sự cố vẫn còn, bạn cần báo lại yêu cầu mới."
        confirmLabel="Huỷ yêu cầu"
        cancelLabel="Giữ lại"
        destructive
        loading={cancelMutation.isPending}
        onConfirm={() => {
          void handleCancel();
        }}
      />
    </div>
  );
}

function SectionCard({
  title,
  icon,
  badge,
  children,
}: {
  title: string;
  icon?: ReactNode;
  badge?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card">
      <div className="flex items-center gap-2 border-b border-border/70 px-4 py-3.5">
        {icon}
        <h2 className="text-h3 font-bold text-foreground">{title}</h2>
        {badge}
      </div>
      <div className="px-4 py-4">{children}</div>
    </section>
  );
}

function DetailSkeleton() {
  return (
    <div aria-hidden className="space-y-5">
      <div className="space-y-3 pb-2">
        <div className="h-4 w-40 animate-pulse rounded bg-muted" />
        <div className="h-8 w-64 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
        <div className="space-y-4">
          <div className="h-52 animate-pulse rounded-2xl border border-border bg-surface-raised" />
          <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface-raised" />
          <div className="h-48 animate-pulse rounded-2xl border border-border bg-surface-raised" />
        </div>
        <div className="space-y-4">
          <div className="h-72 animate-pulse rounded-2xl border border-border bg-surface-raised" />
        </div>
      </div>
    </div>
  );
}

function HeaderSkeletonBreadcrumb() {
  return (
    <div aria-hidden className="space-y-3 pb-2">
      <div className="h-4 w-40 animate-pulse rounded bg-muted" />
      <div className="h-8 w-64 animate-pulse rounded bg-muted" />
    </div>
  );
}

function MaintenanceImageTile({
  image,
  index,
  onOpen,
}: {
  image: MaintenanceImage;
  index: number;
  onOpen: () => void;
}) {
  const [failed, setFailed] = useState(false);

  if (image.url === null || failed) {
    return (
      <div
        role="img"
        aria-label={`Ảnh sự cố ${index + 1} không tải được`}
        className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-lg border border-border bg-muted px-1 text-center text-muted-foreground"
      >
        <ImageOff className="size-5" aria-hidden />
        <span className="text-[10px] leading-tight">Ảnh không tải được</span>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Xem ảnh ${index + 1}`}
      className="group relative block aspect-square w-full overflow-hidden rounded-lg border border-border bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Image
        src={image.url}
        alt={`Ảnh sự cố ${index + 1}`}
        fill
        sizes="(max-width: 640px) 33vw, 200px"
        unoptimized
        onError={() => setFailed(true)}
        className="object-cover transition-transform duration-300 group-hover:scale-105"
      />
    </button>
  );
}

function MissingState() {
  return (
    <EmptyState
      icon={<Wrench className="size-6" aria-hidden />}
      title="Không tìm thấy sự cố"
      description="Yêu cầu này không tồn tại hoặc bạn không có quyền xem."
      action={
        <Button
          nativeButton={false}
          render={<Link href="/tai-khoan/su-co" />}
          className="gap-1.5"
        >
          Về danh sách sự cố
        </Button>
      }
    />
  );
}
