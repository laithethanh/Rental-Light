"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  Building2,
  CalendarClock,
  CalendarDays,
  Inbox,
  MapPin,
  RefreshCw,
  Users,
  Wallet,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  RENTAL_REQUEST_STATUSES,
  type RentalRequest,
  type RentalRequestStatus,
} from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { getActionErrorMessage } from "@/lib/errors";
import { EmptyState } from "@/components/data/empty-state";
import { InfoRow } from "@/components/data/info-row";
import { LoadMore } from "@/components/data/load-more";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { StatusBadge } from "@/components/data/status-badge";
import { Timeline, type TimelineItem } from "@/components/data/timeline";
import { Alert } from "@/components/feedback/alert";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { PageHeader } from "@/components/layout/page-header";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import {
  useCancelRentalRequest,
  useCreateDeposit,
} from "@/components/portal/lease/mutations";
import { useRentalRequests } from "@/components/portal/lease/queries";
import { StatusFilter } from "@/components/portal/lease/status-filter";
import {
  formatDate,
  formatDateTime,
  formatMoney,
  getStatusMeta,
} from "@/lib/format";

const STATUS_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  ...RENTAL_REQUEST_STATUSES.map((status) => ({
    value: status,
    label: getStatusMeta("rental_request", status).label,
  })),
];

const toStatus = (value: string): RentalRequestStatus | undefined =>
  value === ""
    ? undefined
    : (RENTAL_REQUEST_STATUSES as readonly string[]).includes(value)
      ? (value as RentalRequestStatus)
      : undefined;

const canCancelRequest = (status: RentalRequestStatus): boolean =>
  status === "pending" || status === "confirmed" || status === "viewed";

const isDepositStage = (status: RentalRequestStatus): boolean =>
  status === "confirmed" || status === "viewed";

const depositBlockedReason = (request: RentalRequest): string | null => {
  if (!isDepositStage(request.status)) {
    return null;
  }

  if (!request.allowDirectPayment) {
    return "Chủ trọ đang tắt đặt cọc trực tuyến cho nhà này. Vui lòng liên hệ chủ trọ để được hướng dẫn giữ phòng.";
  }

  if (request.room.status === "partially_rented") {
    return "Phòng đang ở ghép nên chưa thể đặt cọc trực tuyến. Hãy đặt lịch xem để chủ trọ thêm bạn vào hợp đồng hiện có.";
  }

  if (request.room.status !== "available") {
    return "Phòng hiện không còn trống để đặt cọc trực tuyến. Vui lòng liên hệ chủ trọ để được hướng dẫn.";
  }

  return null;
};

const canDepositRequest = (request: RentalRequest): boolean =>
  depositBlockedReason(request) === null && isDepositStage(request.status);

export function RentalRequestsPage() {
  const [statusValue, setStatusValue] = useState("");
  const status = toStatus(statusValue);
  const query = useRentalRequests(status);
  const { toast } = useToast();
  const router = useRouter();
  const cancelRequest = useCancelRentalRequest();
  const createDeposit = useCreateDeposit();
  const [detail, setDetail] = useState<RentalRequest | null>(null);
  const [cancelTarget, setCancelTarget] = useState<RentalRequest | null>(null);
  const [depositTarget, setDepositTarget] = useState<RentalRequest | null>(
    null,
  );

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );

  const confirmCancel = async () => {
    if (cancelTarget === null) {
      return;
    }

    try {
      await cancelRequest.mutateAsync(cancelTarget.id);
      toast({
        title: "Đã huỷ yêu cầu thuê",
        description: "Bạn có thể gửi yêu cầu mới bất cứ lúc nào.",
        variant: "success",
      });
      setCancelTarget(null);
      setDetail(null);
    } catch (error) {
      toast({
        title: "Không thể huỷ yêu cầu",
        description: getActionErrorMessage(
          error,
          "Không thể huỷ yêu cầu thuê",
          "yêu cầu thuê",
        ),
        variant: "error",
      });
    }
  };

  const handleDeposit = async (request: RentalRequest) => {
    try {
      await createDeposit.mutateAsync({
        roomId: request.room.id,
        rentalRequestId: request.id,
      });
      toast({
        title: "Đã tạo khoản cọc giữ phòng",
        description:
          "Tiếp tục thanh toán tiền cọc để chủ trọ xác nhận giữ phòng cho bạn.",
        variant: "success",
      });
      setDepositTarget(null);
      setDetail(null);
      router.push("/tai-khoan/coc");
    } catch (error) {
      toast({
        title: "Không thể đặt cọc",
        description: getActionErrorMessage(
          error,
          "Không thể đặt cọc giữ phòng",
          "phòng hoặc lịch xem",
        ),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Yêu cầu thuê phòng"
        description="Theo dõi lịch xem phòng và yêu cầu thuê bạn đã gửi tới chủ trọ."
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {query.data === undefined
            ? "Đang tải…"
            : `Đã hiển thị ${items.length} yêu cầu${query.hasNextPage ? " · còn nữa, bấm “Tải thêm” bên dưới" : ""}`}
        </p>
        <StatusFilter
          id="rental-request-status"
          label="Lọc yêu cầu theo trạng thái"
          value={statusValue}
          options={STATUS_OPTIONS}
          onChange={setStatusValue}
        />
      </div>

      {query.isPending ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonCard key={index} variant="row" />
          ))}
        </div>
      ) : query.isError ? (
        <Alert variant="destructive" title="Không tải được yêu cầu thuê">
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
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Inbox className="size-6" aria-hidden />}
          title="Bạn chưa có yêu cầu thuê nào"
          description="Tìm phòng phù hợp và gửi lịch xem — chủ trọ sẽ phản hồi cho bạn."
          action={
            <Button nativeButton={false} render={<Link href="/tin-dang" />}>
              Tìm phòng ngay
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {items.map((request) => (
              <RentalRequestCard
                key={request.id}
                request={request}
                onOpen={() => setDetail(request)}
                onCancel={() => setCancelTarget(request)}
                onDeposit={() => setDepositTarget(request)}
                depositLoading={createDeposit.isPending}
              />
            ))}
          </ul>

          <LoadMore
            hasMore={query.hasNextPage}
            loading={query.isFetchingNextPage}
            onLoadMore={() => {
              void query.fetchNextPage();
            }}
          />
        </div>
      )}

      {detail !== null && (
        <RentalRequestDetailDialog
          request={detail}
          onClose={() => setDetail(null)}
          onRequestCancel={(request) => setCancelTarget(request)}
          onDeposit={() => setDepositTarget(detail)}
          depositLoading={createDeposit.isPending}
        />
      )}

      <ConfirmDialog
        open={depositTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDepositTarget(null);
          }
        }}
        title="Đặt cọc giữ phòng?"
        description={
          depositTarget === null
            ? ""
            : `Bạn sắp đặt cọc ${formatMoney(depositTarget.room.depositAmount)} cho phòng ${depositTarget.room.roomNumber} — ${depositTarget.room.house.name}. Sau khi tạo, bạn cần thanh toán trong thời hạn giữ phòng.`
        }
        confirmLabel="Đặt cọc"
        cancelLabel="Xem lại"
        loading={createDeposit.isPending}
        onConfirm={() => {
          if (depositTarget !== null) {
            void handleDeposit(depositTarget);
          }
        }}
      />

      <ConfirmDialog
        open={cancelTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setCancelTarget(null);
          }
        }}
        title="Huỷ yêu cầu thuê?"
        description="Chủ trọ sẽ không nhận được lịch hẹn này nữa. Thao tác không thể hoàn tác."
        confirmLabel="Huỷ yêu cầu"
        cancelLabel="Giữ lại"
        destructive
        loading={cancelRequest.isPending}
        onConfirm={() => {
          void confirmCancel();
        }}
      />
    </div>
  );
}

function RentalRequestCard({
  request,
  onOpen,
  onCancel,
  onDeposit,
  depositLoading,
}: {
  request: RentalRequest;
  onOpen: () => void;
  onCancel: () => void;
  onDeposit: () => void;
  depositLoading: boolean;
}) {
  const blockedReason = depositBlockedReason(request);

  return (
    <li>
      <article className="rounded-2xl border border-border bg-surface-raised p-4 shadow-card transition-shadow hover:shadow-pop sm:p-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
            <Building2 className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-foreground">
                Phòng {request.room.roomNumber} — {request.room.house.name}
              </h2>
              <StatusBadge domain="rental_request" status={request.status} />
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {request.room.house.address}
            </p>

            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <CalendarClock className="size-4 shrink-0" aria-hidden />
                {formatDateTime(request.appointmentDate)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="size-4 shrink-0" aria-hidden />
                {request.quantityPeople} người
              </span>
              {request.expectedMoveInDate !== null && (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4 shrink-0" aria-hidden />
                  Dự kiến dọn vào {formatDate(request.expectedMoveInDate)}
                </span>
              )}
            </div>

            {request.note !== null && request.note.trim() !== "" && (
              <p className="mt-3 line-clamp-2 rounded-lg bg-muted/60 px-3 py-2 text-xs italic text-muted-foreground">
                “{request.note}”
              </p>
            )}
          </div>
        </div>

        {blockedReason !== null && (
          <p className="mt-3 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            {blockedReason}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <Button variant="outline" size="lg" className="h-9" onClick={onOpen}>
            Xem chi tiết
          </Button>
          {canDepositRequest(request) && (
            <Button
              size="lg"
              className="h-9"
              disabled={depositLoading}
              onClick={onDeposit}
            >
              <Wallet className="size-4" aria-hidden />
              Đặt cọc giữ phòng
            </Button>
          )}
          {canCancelRequest(request.status) && (
            <Button
              variant="destructive"
              size="lg"
              className="h-9"
              onClick={onCancel}
            >
              Huỷ yêu cầu
            </Button>
          )}
        </div>
      </article>
    </li>
  );
}

const buildTimeline = (request: RentalRequest): TimelineItem[] => {
  const created: TimelineItem = {
    title: "Gửi yêu cầu",
    time: formatDateTime(request.createdAt),
    state: "done",
  };

  switch (request.status) {
    case "pending":
      return [created, { title: "Chờ chủ trọ xác nhận", state: "current" }];
    case "confirmed":
      return [
        created,
        {
          title: "Chủ trọ đã xác nhận",
          time: request.handledAt === null ? undefined : formatDateTime(request.handledAt),
          state: "done",
        },
        { title: "Xem phòng", state: "current" },
      ];
    case "viewed":
      return [
        created,
        {
          title: "Chủ trọ đã xác nhận",
          time: request.handledAt === null ? undefined : formatDateTime(request.handledAt),
          state: "done",
        },
        { title: "Đã xem phòng", state: "done" },
        { title: "Hoàn tất", state: "current" },
      ];
    case "completed":
      return [
        created,
        { title: "Chủ trọ đã xác nhận", state: "done" },
        { title: "Đã xem phòng", state: "done" },
        {
          title: "Hoàn tất",
          time: request.handledAt === null ? undefined : formatDateTime(request.handledAt),
          state: "done",
        },
      ];
    case "rejected":
      return [
        created,
        {
          title: "Bị từ chối",
          description: request.rejectReason ?? undefined,
          time: request.handledAt === null ? undefined : formatDateTime(request.handledAt),
          state: "current",
        },
      ];
    case "no_show":
      return [
        created,
        { title: "Chủ trọ đã xác nhận", state: "done" },
        {
          title: "Không đến xem phòng",
          time: request.handledAt === null ? undefined : formatDateTime(request.handledAt),
          state: "current",
        },
      ];
    case "canceled":
      return [
        created,
        {
          title: "Đã huỷ",
          time: formatDateTime(request.updatedAt),
          state: "current",
        },
      ];
    default:
      return [created];
  }
};

function RentalRequestDetailDialog({
  request,
  onClose,
  onRequestCancel,
  onDeposit,
  depositLoading,
}: {
  request: RentalRequest;
  onClose: () => void;
  onRequestCancel: (request: RentalRequest) => void;
  onDeposit: () => void;
  depositLoading: boolean;
}) {
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-dialog max-h-[90dvh] overflow-y-auto rounded-t-2xl border border-border bg-surface-raised p-5 shadow-pop outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[85dvh] sm:w-[30rem] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-h3 font-bold text-foreground">
                Chi tiết yêu cầu
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                Phòng {request.room.roomNumber} · {request.room.house.name}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>

          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-sunken px-3.5 py-3">
            <p className="text-sm font-semibold text-foreground">
              Mã yêu cầu #{request.id}
            </p>
            <StatusBadge domain="rental_request" status={request.status} withDot />
          </div>

          {request.status === "rejected" && request.rejectReason !== null && (
            <Alert variant="destructive" title="Lý do từ chối" className="mb-4">
              {request.rejectReason}
            </Alert>
          )}

          <div className="rounded-xl border border-border p-3.5">
            <InfoRow label="Ngày & giờ xem" value={formatDateTime(request.appointmentDate)} />
            <InfoRow label="Số người" value={`${request.quantityPeople} người`} />
            <InfoRow
              label="Dự kiến dọn vào"
              value={
                request.expectedMoveInDate === null
                  ? "Chưa xác định"
                  : formatDate(request.expectedMoveInDate)
              }
            />
            <InfoRow
              label="Giá thuê"
              value={formatMoney(request.room.priceRoom, { unit: "tháng" })}
            />
            <InfoRow label="Địa chỉ" value={request.room.house.address} />
          </div>

          {request.note !== null && request.note.trim() !== "" && (
            <div className="mt-3 rounded-xl bg-muted/60 p-3.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Ghi chú của bạn
              </p>
              <p className="mt-1 text-sm text-foreground">{request.note}</p>
            </div>
          )}

          <div className="mt-5">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Tiến trình
            </p>
            <Timeline items={buildTimeline(request)} />
          </div>

          {depositBlockedReason(request) !== null && (
            <p className="mt-4 rounded-xl border border-border bg-muted/60 px-3.5 py-3 text-xs text-muted-foreground">
              {depositBlockedReason(request)}
            </p>
          )}

          {canDepositRequest(request) && (
            <Button
              className="mt-5 h-10 w-full"
              disabled={depositLoading}
              onClick={onDeposit}
            >
              <Wallet className="size-4" aria-hidden />
              Đặt cọc giữ phòng
            </Button>
          )}

          {canCancelRequest(request.status) && (
            <Button
              variant="destructive"
              className="mt-2 h-10 w-full"
              onClick={() => onRequestCancel(request)}
            >
              Huỷ yêu cầu
            </Button>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
