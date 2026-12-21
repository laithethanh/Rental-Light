import type { HouseRentalRequest } from "@repo/types";
import { isPastMoment } from "@repo/formatters";
import { Button, StatusBadge } from "@repo/ui";
import {
  BadgeCheck,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  Phone,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from "lucide-react";
import {
  displayOrDash,
  formatDateValue,
  formatDateTimeValue,
  formatRelative,
  getInitials,
} from "../../lib/format";

export interface RequestCardProps {
  request: HouseRentalRequest;
  onOpen: () => void;
  canHandle?: boolean;
  busy?: boolean;
  onConfirm?: () => void;
  onReject?: () => void;
  onMarkViewed?: () => void;
  onMarkNoShow?: () => void;
  onAcceptOccupant?: () => void;
}

export function RequestCard({
  request,
  onOpen,
  canHandle = false,
  busy = false,
  onConfirm,
  onReject,
  onMarkViewed,
  onMarkNoShow,
  onAcceptOccupant,
}: RequestCardProps) {
  const tenantName = request.tenant.fullName ?? "Khách thuê";
  const hasNote = request.note !== null && request.note.trim() !== "";
  const showConfirm = canHandle && request.status === "pending" && onConfirm !== undefined;
  const showReject = canHandle && request.status === "pending" && onReject !== undefined;
  const showViewed = canHandle && request.status === "confirmed" && onMarkViewed !== undefined;
  const showNoShow = canHandle && request.status === "confirmed" && onMarkNoShow !== undefined;
  const showAcceptOccupant =
    canHandle && request.status === "viewed" && onAcceptOccupant !== undefined;
  const appointmentPast =
    request.status === "pending" && isPastMoment(request.appointmentDate);

  return (
    <li>
      <article className="group surface-panel overflow-hidden transition-colors hover:border-primary/40">
        <button
          type="button"
          onClick={onOpen}
          className="w-full px-3.5 py-3.5 text-left transition-colors outline-none hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:px-4"
        >
          <div className="flex items-start gap-3">
            <span
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-semibold text-primary"
              aria-hidden
            >
              {getInitials(tenantName)}
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {tenantName}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="size-3.5" strokeWidth={1.9} aria-hidden />
                      {displayOrDash(request.tenant.phone)}
                    </span>
                    <span aria-hidden>·</span>
                    <span>Phòng {request.room.roomNumber}</span>
                  </p>
                </div>
                <StatusBadge domain="rental_request" status={request.status} />
              </div>

              <div className="mt-2.5 grid gap-1.5 text-xs text-muted-foreground sm:grid-cols-2">
                <span className="inline-flex items-center gap-1.5">
                  <CalendarClock
                    className="size-3.5 shrink-0"
                    strokeWidth={1.9}
                    aria-hidden
                  />
                  <span className="truncate">
                    Hẹn xem: {formatDateTimeValue(request.appointmentDate)}
                  </span>
                  {appointmentPast ? (
                    <span className="shrink-0 rounded-full bg-status-yellow-bg px-1.5 py-0.5 text-[10px] font-medium text-status-yellow-fg">
                      Quá hẹn
                    </span>
                  ) : null}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="size-3.5 shrink-0" strokeWidth={1.9} aria-hidden />
                  {request.quantityPeople} người
                  <span className="text-muted-foreground/70">
                    · {formatRelative(request.createdAt)}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays
                    className="size-3.5 shrink-0"
                    strokeWidth={1.9}
                    aria-hidden
                  />
                  Dự kiến vào:{" "}
                  {request.expectedMoveInDate === null
                    ? "Chưa chọn"
                    : formatDateValue(request.expectedMoveInDate)}
                </span>
              </div>

              {hasNote ? (
                <p className="mt-2 line-clamp-1 rounded-lg bg-muted/50 px-2.5 py-1.5 text-xs leading-relaxed text-muted-foreground">
                  {request.note}
                </p>
              ) : null}
            </div>

            <ChevronRight
              className="mt-2 hidden size-4 shrink-0 text-muted-foreground/60 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground sm:block"
              strokeWidth={1.9}
              aria-hidden
            />
          </div>
        </button>

        <div className="flex flex-wrap items-center gap-2 border-t border-border px-3.5 py-2.5 sm:px-4">
            {showConfirm ? (
              <Button
                size="sm"
                loading={busy}
                leftIcon={<BadgeCheck className="size-3.5" strokeWidth={2.1} />}
                onClick={onConfirm}
              >
                Xác nhận
              </Button>
            ) : null}
            {showReject ? (
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:text-destructive"
                disabled={busy}
                leftIcon={<X className="size-3.5" strokeWidth={2.2} />}
                onClick={onReject}
              >
                Từ chối
              </Button>
            ) : null}
            {showViewed ? (
              <Button
                size="sm"
                loading={busy}
                leftIcon={<UserCheck className="size-3.5" strokeWidth={2.1} />}
                onClick={onMarkViewed}
              >
                Đã xem phòng
              </Button>
            ) : null}
            {showNoShow ? (
              <Button
                variant="outline"
                size="sm"
                disabled={busy}
                leftIcon={<UserX className="size-3.5" strokeWidth={2.1} />}
                onClick={onMarkNoShow}
              >
                Khách không đến
              </Button>
            ) : null}
            {showAcceptOccupant ? (
              <Button
                size="sm"
                loading={busy}
                leftIcon={<UserPlus className="size-3.5" strokeWidth={2.1} />}
                onClick={onAcceptOccupant}
              >
                Thêm người ở
              </Button>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              disabled={busy}
              rightIcon={<ChevronRight className="size-3.5" strokeWidth={2} />}
              onClick={onOpen}
            >
              Chi tiết
            </Button>
        </div>
      </article>
    </li>
  );
}
