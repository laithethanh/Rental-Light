import type { HouseRentalRequest } from "@repo/types";
import { isPastMoment } from "@repo/formatters";
import { Button, ConfirmDialog, StatusBadge } from "@repo/ui";
import {
  BadgeCheck,
  CalendarClock,
  CircleSlash,
  Clock3,
  DoorOpen,
  HandCoins,
  Phone,
  UserPlus,
  UserRound,
  Users,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";
import {
  displayOrDash,
  formatDateValue,
  formatDateTimeValue,
  formatRelative,
} from "../../lib/format";
import { ActivityTimeline, type ActivityTimelineItem } from "../ui/activity-timeline";
import { DetailDrawer } from "../ui/detail-drawer";
import { InfoItem } from "../ui/info-item";
import { MoneyText } from "../ui/money-text";
import { RejectReasonDialog } from "./reject-reason-dialog";
import {
  REQUEST_CONFIRM_COPY,
  type RequestConfirmAction,
} from "./request-action-copy";
import { RequestStatusStepper } from "./request-status-stepper";

const HANDLED_LABEL: Record<string, { title: string; tone: "success" | "danger" | "warning" | "info" }> = {
  confirmed: { title: "Đã xác nhận lịch hẹn", tone: "info" },
  viewed: { title: "Khách đã xem phòng", tone: "info" },
  completed: { title: "Hoàn tất xem phòng", tone: "success" },
  rejected: { title: "Đã từ chối yêu cầu", tone: "danger" },
  no_show: { title: "Khách không đến", tone: "warning" },
  canceled: { title: "Khách đã hủy yêu cầu", tone: "warning" },
};

function TerminalBanner({ request }: { request: HouseRentalRequest }) {
  if (request.status === "completed") {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-status-green-fg/25 bg-status-green-bg/50 px-3.5 py-3">
        <BadgeCheck className="mt-0.5 size-4 shrink-0 text-status-green-fg" strokeWidth={2} aria-hidden />
        <div>
          <p className="text-sm font-semibold text-status-green-fg">
            Khách đã hoàn tất xem phòng
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-status-green-fg/90">
            Bạn có thể tiếp tục tạo cọc hoặc hợp đồng cho phòng này khi khách đồng ý thuê.
          </p>
        </div>
      </div>
    );
  }

  const config =
    request.status === "rejected"
      ? {
          icon: <XCircle className="size-4" strokeWidth={2} aria-hidden />,
          title: "Yêu cầu đã bị từ chối",
          description: request.rejectReason ?? "Không có lý do được ghi lại.",
          tone: "border-status-red-fg/25 bg-status-red-bg/50 text-status-red-fg",
        }
      : request.status === "canceled"
        ? {
            icon: <CircleSlash className="size-4" strokeWidth={2} aria-hidden />,
            title: "Khách đã hủy yêu cầu",
            description: "Yêu cầu này không còn hiệu lực để xử lý.",
            tone: "border-border bg-muted/40 text-muted-foreground",
          }
        : {
            icon: <Clock3 className="size-4" strokeWidth={2} aria-hidden />,
            title: "Khách không đến theo lịch hẹn",
            description: "Bạn có thể liên hệ lại nếu khách muốn đặt lịch mới.",
            tone: "border-status-yellow-fg/25 bg-status-yellow-bg/50 text-status-yellow-fg",
          };

  return (
    <div className={cn("flex items-start gap-2.5 rounded-xl border px-3.5 py-3", config.tone)}>
      <span className="mt-0.5 shrink-0">{config.icon}</span>
      <div>
        <p className="text-sm font-semibold">{config.title}</p>
        <p className="mt-0.5 text-xs leading-relaxed opacity-90">{config.description}</p>
      </div>
    </div>
  );
}

export interface RequestDetailDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  request: HouseRentalRequest | null;
  canHandle: boolean;
  busy: boolean;
  onConfirm: (requestId: number) => Promise<void>;
  onReject: (requestId: number, reason: string) => Promise<void>;
  onMarkViewed: (requestId: number) => Promise<void>;
  onMarkNoShow: (requestId: number) => Promise<void>;
  onAcceptOccupant: (requestId: number) => Promise<void>;
}

export function RequestDetailDrawer({
  open,
  onOpenChange,
  request,
  canHandle,
  busy,
  onConfirm,
  onReject,
  onMarkViewed,
  onMarkNoShow,
  onAcceptOccupant,
}: RequestDetailDrawerProps) {
  const [confirmAction, setConfirmAction] =
    useState<RequestConfirmAction | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);

  if (request === null) {
    return (
      <DetailDrawer
        open={open}
        onOpenChange={onOpenChange}
        title="Chi tiết yêu cầu"
        width="lg"
      >
        <p className="text-sm text-muted-foreground">Không tìm thấy yêu cầu.</p>
      </DetailDrawer>
    );
  }

  const tenantName = request.tenant.fullName ?? "Khách thuê";
  const handled = HANDLED_LABEL[request.status];
  const appointmentPast =
    request.status === "pending" && isPastMoment(request.appointmentDate);

  const timeline: ActivityTimelineItem[] = [
    {
      id: "created",
      title: "Yêu cầu được tạo",
      description: `Khách đặt lịch xem phòng ${request.room.roomNumber}.`,
      timestamp: request.createdAt,
      tone: "default",
    },
  ];

  if (request.handledAt !== null && handled !== undefined) {
    timeline.push({
      id: "handled",
      title: handled.title,
      description:
        request.status === "rejected" ? request.rejectReason ?? undefined : undefined,
      timestamp: request.handledAt,
      tone: handled.tone,
    });
  }

  if (
    request.status === "completed" &&
    request.updatedAt !== request.handledAt &&
    request.updatedAt !== request.createdAt
  ) {
    timeline.push({
      id: "completed",
      title: "Cập nhật lần cuối",
      timestamp: request.updatedAt,
      tone: "success",
    });
  }

  const footer =
    canHandle && request.status === "pending" ? (
      <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          variant="outline"
          size="md"
          disabled={busy}
          onClick={() => setRejectOpen(true)}
        >
          Từ chối
        </Button>
        <Button
          size="md"
          loading={busy}
          leftIcon={<BadgeCheck className="size-4" strokeWidth={1.9} />}
          onClick={() => setConfirmAction("confirm")}
        >
          Xác nhận lịch
        </Button>
      </div>
    ) : canHandle && request.status === "confirmed" ? (
      <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          variant="outline"
          size="md"
          disabled={busy}
          onClick={() => setConfirmAction("no_show")}
        >
          Khách không đến
        </Button>
        <Button
          size="md"
          loading={busy}
          leftIcon={<Users className="size-4" strokeWidth={1.9} />}
          onClick={() => setConfirmAction("viewed")}
        >
          Đã xem phòng
        </Button>
      </div>
    ) : canHandle && request.status === "viewed" ? (
      <div className="flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          size="md"
          loading={busy}
          leftIcon={<UserPlus className="size-4" strokeWidth={1.9} />}
          onClick={() => setConfirmAction("accept_occupant")}
        >
          Thêm người ở
        </Button>
      </div>
    ) : undefined;

  return (
    <>
      <DetailDrawer
        open={open}
        onOpenChange={onOpenChange}
        width="lg"
        title={tenantName}
        badge={<StatusBadge domain="rental_request" status={request.status} />}
        description={
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Phòng {request.room.roomNumber}</span>
            <span aria-hidden>·</span>
            <span>{request.room.house.name}</span>
          </span>
        }
        footer={footer}
      >
        <div className="space-y-5">
          <RequestStatusStepper status={request.status} />
          <TerminalBanner request={request} />

          {request.status === "confirmed" ||
          request.status === "viewed" ||
          request.status === "completed" ? (
            <div className="flex flex-col gap-2 rounded-xl border border-primary/20 bg-primary/[0.04] px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <HandCoins
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  strokeWidth={1.9}
                  aria-hidden
                />
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    Khách cần đặt cọc để giữ phòng
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    Theo dõi khoản cọc và lệnh hoàn của nhà này sau khi khách đồng ý thuê.
                  </p>
                </div>
              </div>
              <Link
                to={`/houses/${request.room.house.id}/deposits`}
                className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              >
                Mở danh sách cọc
              </Link>
            </div>
          ) : null}

          <section className="grid gap-2 sm:grid-cols-2">
            <InfoItem
              icon={<DoorOpen strokeWidth={1.9} />}
              label="Phòng quan tâm"
              value={
                <Link
                  to={`/houses/${request.room.house.id}/rooms`}
                  className="text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  Phòng {request.room.roomNumber}
                </Link>
              }
            />
            <InfoItem
              icon={<Phone strokeWidth={1.9} />}
              label="Điện thoại"
              value={
                request.tenant.phone !== null && request.tenant.phone.trim() !== "" ? (
                  <a
                    href={`tel:${request.tenant.phone}`}
                    className="text-primary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {request.tenant.phone}
                  </a>
                ) : (
                  "-"
                )
              }
            />
            <InfoItem
              icon={<CalendarClock strokeWidth={1.9} />}
              label="Lịch hẹn xem"
              value={
                <span className="flex flex-wrap items-center gap-1.5">
                  <span>{formatDateTimeValue(request.appointmentDate)}</span>
                  {appointmentPast ? (
                    <span className="rounded-full bg-status-yellow-bg px-2 py-0.5 text-[10px] font-medium text-status-yellow-fg">
                      Quá hẹn
                    </span>
                  ) : null}
                </span>
              }
            />
            <InfoItem
              icon={<Users strokeWidth={1.9} />}
              label="Số người dự kiến"
              value={`${request.quantityPeople} người`}
            />
            <InfoItem
              icon={<UserRound strokeWidth={1.9} />}
              label="Dự kiến vào ở"
              value={
                request.expectedMoveInDate === null
                  ? "-"
                  : formatDateValue(request.expectedMoveInDate)
              }
            />
            <InfoItem
              icon={<Clock3 strokeWidth={1.9} />}
              label="Gửi lúc"
              value={`${formatDateTimeValue(request.createdAt)} (${formatRelative(request.createdAt)})`}
            />
            <InfoItem
              icon={<Clock3 strokeWidth={1.9} />}
              label="Cập nhật"
              value={formatDateTimeValue(request.updatedAt)}
            />
          </section>

          <section className="rounded-xl border border-border bg-muted/20 px-3.5 py-3">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-sm font-semibold text-foreground">Giá phòng</h3>
              <MoneyText value={request.room.priceRoom} className="text-sm" />
            </div>
          </section>

          <section>
            <h3 className="text-sm font-semibold text-foreground">Ghi chú của khách</h3>
            <p className="mt-1.5 rounded-xl border border-border bg-muted/20 px-3.5 py-3 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
              {displayOrDash(request.note)}
            </p>
          </section>

          <section>
            <h3 className="mb-3 text-sm font-semibold text-foreground">Tiến trình</h3>
            <ActivityTimeline items={timeline} />
          </section>
        </div>
      </DetailDrawer>

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(next) => {
          if (!next) setConfirmAction(null);
        }}
        title={confirmAction === null ? "" : REQUEST_CONFIRM_COPY[confirmAction].title}
        description={
          confirmAction === null
            ? undefined
            : REQUEST_CONFIRM_COPY[confirmAction].description
        }
        confirmLabel={
          confirmAction === null
            ? "Xác nhận"
            : REQUEST_CONFIRM_COPY[confirmAction].confirmLabel
        }
        variant={confirmAction === "no_show" ? "destructive" : "primary"}
        loading={busy}
        onConfirm={async () => {
          if (confirmAction === "confirm") await onConfirm(request.id);
          else if (confirmAction === "viewed") await onMarkViewed(request.id);
          else if (confirmAction === "no_show") await onMarkNoShow(request.id);
          else if (confirmAction === "accept_occupant") {
            await onAcceptOccupant(request.id);
          }
          setConfirmAction(null);
        }}
      />

      <RejectReasonDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        tenantName={tenantName}
        onReject={(reason) => onReject(request.id, reason)}
      />
    </>
  );
}
