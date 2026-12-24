import { getStatusMeta } from "@repo/formatters";
import type { MyListing } from "@repo/types";
import { Button, IconButton, StatusBadge } from "@repo/ui";
import {
  AlertTriangle,
  Clock3,
  CreditCard,
  Eye,
  EyeOff,
  Maximize2,
  Pencil,
  RefreshCw,
  Rocket,
  RotateCw,
  Send,
  Sparkles,
  Trash2,
} from "lucide-react";
import { cn } from "../../lib/cn";
import {
  formatCount,
  formatDateTimeValue,
  formatRelative,
  remainingDaysLabel,
} from "../../lib/format";
import { MoneyText } from "../ui/money-text";
import { categoryIcon, listingPublicUrl } from "./listing-utils";

export interface ListingCardProps {
  listing: MyListing;
  canUpdate: boolean;
  busy: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onSubmit: () => void;
  onBoost: () => void;
  onRenew: () => void;
  onToggleVisibility: (hidden: boolean) => void;
  onRefresh: () => void;
  onResume: () => void;
  resuming: boolean;
}

export function ListingCard({
  listing,
  canUpdate,
  busy,
  onEdit,
  onDelete,
  onSubmit,
  onBoost,
  onRenew,
  onToggleVisibility,
  onRefresh,
  onResume,
  resuming,
}: ListingCardProps) {
  const Icon = categoryIcon(listing.category);
  const statusMeta = getStatusMeta("listing", listing.status);
  const location = [listing.wardName, listing.districtName, listing.provinceName]
    .filter((part): part is string => part !== null && part.trim() !== "")
    .join(", ");
  const expiresLabel = remainingDaysLabel(listing.expiresAt);
  const showEdit =
    canUpdate &&
    (listing.status === "draft" ||
      listing.status === "rejected" ||
      listing.status === "hidden");
  const deletable = canUpdate && (showEdit || listing.status === "expired");
  const publicUrl = listingPublicUrl(listing.slug);

  return (
    <article className="flex h-full flex-col overflow-visible rounded-2xl border border-border bg-card shadow-card transition-shadow hover:shadow-lg">
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-t-2xl bg-gradient-to-br from-primary/20 via-primary/5 to-muted">
        <div className="flex h-full items-center justify-center">
          <Icon className="size-12 text-primary/50" strokeWidth={1.4} aria-hidden />
        </div>
        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          {listing.tier === "vip" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-status-yellow-bg px-2.5 py-1 text-[11px] font-semibold text-status-yellow-fg shadow-sm">
              <Sparkles className="size-3" strokeWidth={2} aria-hidden />
              VIP
            </span>
          ) : null}
          {listing.status === "expired" ? (
            <span className="rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-semibold text-muted-foreground shadow-sm backdrop-blur">
              Hết hạn
            </span>
          ) : null}
        </div>
        <div className="absolute top-3 right-3">
          <StatusBadge domain="listing" status={listing.status} />
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0">
          <h3
            title={listing.title}
            className="line-clamp-2 text-base leading-snug font-semibold text-foreground"
          >
            {listing.title}
          </h3>
          <p className="mt-1 line-clamp-1 text-xs text-muted-foreground">
            {location !== "" ? location : "Chưa cập nhật địa chỉ"}
          </p>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-2">
          <MoneyText
            value={listing.price}
            unit="/tháng"
            className="text-base font-bold"
          />
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            {listing.area !== null && listing.area !== "" ? (
              <span className="inline-flex items-center gap-1">
                <Maximize2 className="size-3.5" strokeWidth={1.8} aria-hidden />
                {listing.area} m²
              </span>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <Eye className="size-3.5" strokeWidth={1.8} aria-hidden />
              {formatCount(listing.viewCount)}
            </span>
          </div>
        </div>

        <dl className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {listing.publishedAt !== null ? (
            <div
              className="flex items-center gap-1"
              title={formatDateTimeValue(listing.publishedAt)}
            >
              <Clock3 className="size-3" strokeWidth={1.8} aria-hidden />
              <dt className="sr-only">Đăng</dt>
              <dd>Đăng {formatRelative(listing.publishedAt)}</dd>
            </div>
          ) : null}
          {expiresLabel !== null ? (
            <div
              className={cn(
                "flex items-center gap-1",
                listing.status === "expired" && "text-destructive",
              )}
              title={formatDateTimeValue(listing.expiresAt)}
            >
              <dt className="sr-only">Hạn</dt>
              <dd>{expiresLabel}</dd>
            </div>
          ) : null}
          <div
            className="flex items-center gap-1"
            title={formatDateTimeValue(listing.updatedAt)}
          >
            <dt className="sr-only">Cập nhật</dt>
            <dd>Cập nhật {formatRelative(listing.updatedAt)}</dd>
          </div>
        </dl>

        {listing.status === "rejected" &&
        listing.rejectReason !== null &&
        listing.rejectReason.trim() !== "" ? (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/5 p-2.5 text-xs leading-relaxed text-destructive">
            <AlertTriangle
              className="mt-0.5 size-3.5 shrink-0"
              strokeWidth={1.9}
              aria-hidden
            />
            <p>
              <span className="font-semibold">Lý do từ chối: </span>
              {listing.rejectReason}
            </p>
          </div>
        ) : null}

        {listing.status === "pending_payment" ? (
          <div className="flex items-start gap-2 rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/60 p-2.5 text-xs leading-relaxed text-status-yellow-fg">
            <Clock3
              className="mt-0.5 size-3.5 shrink-0"
              strokeWidth={1.9}
              aria-hidden
            />
            <p>
              Tin đang chờ xác nhận thanh toán. Nhấn &quot;Thanh toán lại&quot;
              để tiếp tục giao dịch VNPay hoặc &quot;Kiểm tra lại&quot; nếu bạn
              đã thanh toán xong.
            </p>
          </div>
        ) : null}

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
          <ListingPrimaryAction
            status={listing.status}
            canUpdate={canUpdate}
            busy={busy}
            resuming={resuming}
            onEdit={onEdit}
            onSubmit={onSubmit}
            onBoost={onBoost}
            onRenew={onRenew}
            onToggleVisibility={onToggleVisibility}
            onRefresh={onRefresh}
            onResume={onResume}
          />

          {showEdit ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onEdit}
              disabled={busy}
              leftIcon={<Pencil className="size-3.5" strokeWidth={1.9} aria-hidden />}
            >
              Sửa
            </Button>
          ) : canUpdate && listing.status === "published" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onEdit}
              disabled={busy}
            >
              Xem chi tiết
            </Button>
          ) : null}

          {canUpdate && listing.status === "pending_review" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onDelete}
              disabled={busy}
              className="ml-auto border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
              leftIcon={<Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden />}
            >
              Hủy tin
            </Button>
          ) : null}

          {listing.status === "published" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onToggleVisibility(true)}
              disabled={busy || !canUpdate}
              leftIcon={<EyeOff className="size-3.5" strokeWidth={1.9} aria-hidden />}
            >
              Ẩn tin
            </Button>
          ) : null}

          {listing.status === "published" ? (
            <a
              href={publicUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-8 items-center rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              Xem tin công khai
            </a>
          ) : null}

          {deletable ? (
            <IconButton
              type="button"
              label={`Xóa tin "${listing.title}"`}
              variant="ghost"
              size="sm"
              onClick={onDelete}
              disabled={busy}
              className="ml-auto text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden />
            </IconButton>
          ) : null}
        </div>

        {listing.status === "pending_review" ? (
          <p className="text-[11px] text-muted-foreground">
            Tin đang chờ admin duyệt. Bạn sẽ nhận được thông báo khi có kết quả.
          </p>
        ) : null}
        {!canUpdate && listing.status !== "pending_payment" ? (
          <p className="text-[11px] text-muted-foreground">
            Bạn chỉ có quyền xem tin đăng, không thể chỉnh sửa.
          </p>
        ) : null}
        <span className="sr-only">{statusMeta.label}</span>
      </div>
    </article>
  );
}

interface ListingPrimaryActionProps {
  status: MyListing["status"];
  canUpdate: boolean;
  busy: boolean;
  resuming: boolean;
  onEdit: () => void;
  onSubmit: () => void;
  onBoost: () => void;
  onRenew: () => void;
  onToggleVisibility: (hidden: boolean) => void;
  onRefresh: () => void;
  onResume: () => void;
}

function ListingPrimaryAction({
  status,
  canUpdate,
  busy,
  resuming,
  onEdit,
  onSubmit,
  onBoost,
  onRenew,
  onToggleVisibility,
  onRefresh,
  onResume,
}: ListingPrimaryActionProps) {
  if (status === "pending_payment") {
    return (
      <>
        <Button
          type="button"
          size="sm"
          loading={resuming}
          disabled={busy || resuming}
          onClick={onResume}
          leftIcon={
            resuming ? undefined : (
              <CreditCard className="size-3.5" strokeWidth={1.9} aria-hidden />
            )
          }
        >
          Thanh toán lại
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          loading={busy}
          disabled={busy || resuming}
          onClick={onRefresh}
          leftIcon={
            busy ? undefined : (
              <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
            )
          }
        >
          Kiểm tra lại
        </Button>
      </>
    );
  }

  if (!canUpdate) {
    return (
      <Button type="button" size="sm" variant="outline" onClick={onEdit} disabled={busy}>
        Xem chi tiết
      </Button>
    );
  }

  switch (status) {
    case "draft":
      return (
        <Button
          type="button"
          size="sm"
          loading={busy}
          onClick={onSubmit}
          leftIcon={
            busy ? undefined : (
              <Send className="size-3.5" strokeWidth={1.9} aria-hidden />
            )
          }
        >
          Gửi duyệt
        </Button>
      );
    case "rejected":
      return (
        <Button
          type="button"
          size="sm"
          loading={busy}
          onClick={onSubmit}
          leftIcon={
            busy ? undefined : (
              <RotateCw className="size-3.5" strokeWidth={1.9} aria-hidden />
            )
          }
        >
          Gửi duyệt lại
        </Button>
      );
    case "published":
      return (
        <Button
          type="button"
          size="sm"
          loading={busy}
          onClick={onBoost}
          leftIcon={
            busy ? undefined : (
              <Rocket className="size-3.5" strokeWidth={1.9} aria-hidden />
            )
          }
        >
          Đẩy tin
        </Button>
      );
    case "hidden":
      return (
        <Button
          type="button"
          size="sm"
          loading={busy}
          onClick={() => onToggleVisibility(false)}
          leftIcon={
            busy ? undefined : (
              <Eye className="size-3.5" strokeWidth={1.9} aria-hidden />
            )
          }
        >
          Hiện lại
        </Button>
      );
    case "expired":
      return (
        <Button
          type="button"
          size="sm"
          loading={busy}
          onClick={onRenew}
          leftIcon={
            busy ? undefined : (
              <RotateCw className="size-3.5" strokeWidth={1.9} aria-hidden />
            )
          }
        >
          Gia hạn
        </Button>
      );
    case "pending_review":
    case "canceled":
      return (
        <Button type="button" size="sm" variant="outline" onClick={onEdit} disabled={busy}>
          Xem chi tiết
        </Button>
      );
    default:
      return null;
  }
}
