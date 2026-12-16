import type { AdminListingDetail } from "@repo/api-client";
import { categoryLabel, getStatusMeta, tierLabel } from "@repo/formatters";
import { Button, StatusBadge } from "@repo/ui";
import {
  ArrowLeft,
  Clock3,
  Eye,
  MapPin,
  Maximize2,
  Phone,
  Sparkles,
  UserRound,
} from "lucide-react";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  formatCount,
  formatDateTimeValue,
  formatHouseLocation,
  formatVnd,
  formatRelative,
  remainingDaysLabel,
} from "../../lib/format";
import { cn } from "../../lib/cn";
import { MoneyText } from "../ui/money-text";
import { PageHeader } from "../ui/page-header";
import { categoryIcon, listingPublicUrl } from "./listing-utils";

export interface ListingReadOnlyViewProps {
  detail: AdminListingDetail;
  canUpdate: boolean;
}

const readOnlyReason = (
  detail: AdminListingDetail,
  canUpdate: boolean,
): string => {
  if (!canUpdate) return "Bạn chỉ có quyền xem tin đăng, không thể chỉnh sửa.";
  switch (detail.status) {
    case "pending_payment":
      return "Tin đang chờ xác nhận thanh toán nên chưa thể chỉnh sửa. Quay lại danh sách và bấm “Kiểm tra lại” sau khi hoàn tất thanh toán.";
    case "pending_review":
      return "Tin đang chờ admin duyệt nên không thể chỉnh sửa. Bạn sẽ nhận được thông báo khi có kết quả.";
    case "published":
      return "Tin đang hiển thị công khai nên không thể chỉnh sửa trực tiếp. Hãy ẩn tin ở trang danh sách nếu muốn thay đổi nội dung.";
    case "canceled":
      return "Tin đã bị hủy nên chỉ có thể xem lại thông tin.";
    default:
      return "Tin đăng hiện không thể chỉnh sửa.";
  }
};

export function ListingReadOnlyView({
  detail,
  canUpdate,
}: ListingReadOnlyViewProps) {
  const navigate = useNavigate();
  const Icon = categoryIcon(detail.category);
  const images = detail.images
    .filter((image) => image.url !== null && image.url !== "")
    .sort(
      (a, b) =>
        Number(b.isPrimary) - Number(a.isPrimary) ||
        a.sortOrder - b.sortOrder,
    );
  const location = formatHouseLocation({
    address: detail.address,
    wardName: detail.wardName,
    districtName: detail.districtName,
    provinceName: detail.provinceName,
  });
  const expiresLabel = remainingDaysLabel(detail.expiresAt);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Chi tiết tin đăng"
        eyebrow="Tin đăng cho thuê"
        breadcrumbs={[
          { label: "Tin đăng", to: "/listings" },
          { label: detail.title },
        ]}
        description={readOnlyReason(detail, canUpdate)}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => navigate("/listings")}
              leftIcon={
                <ArrowLeft className="size-3.5" strokeWidth={1.9} aria-hidden />
              }
            >
              Quay lại danh sách
            </Button>
            {detail.status === "published" ? (
              <a
                href={listingPublicUrl(detail.slug)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Xem tin công khai
              </a>
            ) : null}
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <section className="surface-panel overflow-hidden">
            <div className="relative aspect-[16/9] w-full bg-gradient-to-br from-primary/20 via-primary/5 to-muted">
              {images[0]?.url != null ? (
                <img
                  src={images[0].url}
                  alt={detail.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <Icon
                    className="size-14 text-primary/50"
                    strokeWidth={1.4}
                    aria-hidden
                  />
                </div>
              )}
              <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                {detail.tier === "vip" ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-status-yellow-bg px-2.5 py-1 text-[11px] font-semibold text-status-yellow-fg shadow-sm">
                    <Sparkles className="size-3" strokeWidth={2} aria-hidden />
                    VIP
                  </span>
                ) : null}
                <span className="rounded-full bg-background/90 px-2.5 py-1 text-[11px] font-semibold text-foreground shadow-sm backdrop-blur">
                  {categoryLabel(detail.category)}
                </span>
              </div>
              <div className="absolute top-3 right-3">
                <StatusBadge domain="listing" status={detail.status} />
              </div>
              {images.length > 1 ? (
                <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
                  {images.length} ảnh
                </span>
              ) : null}
            </div>

            <div className="space-y-4 p-4 sm:p-5">
              <div>
                <h1 className="text-lg font-bold leading-snug text-foreground sm:text-xl">
                  {detail.title}
                </h1>
                <p className="mt-1.5 flex items-start gap-1.5 text-sm text-muted-foreground">
                  <MapPin
                    className="mt-0.5 size-4 shrink-0"
                    strokeWidth={1.8}
                    aria-hidden
                  />
                  {location}
                </p>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <MoneyText
                  value={detail.price}
                  unit="/tháng"
                  className="text-xl font-bold"
                />
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                  {detail.area !== null && detail.area !== "" ? (
                    <span className="inline-flex items-center gap-1">
                      <Maximize2
                        className="size-3.5"
                        strokeWidth={1.8}
                        aria-hidden
                      />
                      {detail.area} m²
                    </span>
                  ) : null}
                  {detail.depositAmount !== null &&
                  detail.depositAmount !== "" ? (
                    <span>Tiền cọc {formatVnd(detail.depositAmount)}</span>
                  ) : null}
                </div>
              </div>

              {detail.status === "rejected" &&
              detail.rejectReason !== null &&
              detail.rejectReason.trim() !== "" ? (
                <div className="rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm leading-relaxed text-destructive">
                  <p className="font-semibold">Lý do từ chối</p>
                  <p className="mt-1">{detail.rejectReason}</p>
                </div>
              ) : null}

              <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm leading-relaxed text-muted-foreground">
                {readOnlyReason(detail, canUpdate)}
              </div>

              {images.length > 1 ? (
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Thư viện ảnh
                  </h2>
                  <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {images.map((image, index) => (
                      <div
                        key={image.id}
                        className={cn(
                          "relative aspect-[4/3] overflow-hidden rounded-xl border bg-muted",
                          image.isPrimary ? "border-primary" : "border-border",
                        )}
                      >
                        {image.url != null ? (
                          <img
                            src={image.url}
                            alt={`Ảnh tin đăng ${index + 1}`}
                            className="h-full w-full object-cover"
                          />
                        ) : null}
                        {image.isPrimary ? (
                          <span className="absolute top-2 left-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">
                            Ảnh chính
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}

              <div>
                <h2 className="text-sm font-semibold text-foreground">Mô tả</h2>
                <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                  {detail.description}
                </p>
              </div>

              {detail.amenities.length > 0 ? (
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Tiện ích
                  </h2>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {detail.amenities.map((amenity) => (
                      <span
                        key={amenity.id}
                        className="rounded-full border border-border bg-muted/60 px-2.5 py-1 text-xs font-medium text-foreground"
                      >
                        {amenity.name}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="surface-panel space-y-3 p-4">
            <h2 className="text-sm font-semibold text-foreground">
              Thông tin tin đăng
            </h2>
            <dl className="space-y-2.5 text-sm">
              <InfoRow label="Trạng thái">
                {detail.status === "expired"
                  ? "Đã hết hạn"
                  : getStatusMeta("listing", detail.status).label}
              </InfoRow>
              <InfoRow label="Gói hiện tại">
                {tierLabel(detail.tier)}
                {detail.expiresAt !== null && expiresLabel !== null
                  ? ` · ${expiresLabel}`
                  : ""}
              </InfoRow>
              <InfoRow label="Lượt xem">
                <span className="inline-flex items-center gap-1">
                  <Eye className="size-3.5" strokeWidth={1.8} aria-hidden />
                  {formatCount(detail.viewCount)}
                </span>
              </InfoRow>
              <InfoRow label="Ngày tạo">
                {formatDateTimeValue(detail.createdAt)}
              </InfoRow>
              <InfoRow label="Cập nhật">
                {formatRelative(detail.updatedAt)} ·{" "}
                {formatDateTimeValue(detail.updatedAt)}
              </InfoRow>
              {detail.publishedAt !== null ? (
                <InfoRow label="Đăng lúc">
                  {formatDateTimeValue(detail.publishedAt)}
                </InfoRow>
              ) : null}
              {detail.expiresAt !== null ? (
                <InfoRow label="Hết hạn">
                  <span className="inline-flex items-center gap-1">
                    <Clock3 className="size-3.5" strokeWidth={1.8} aria-hidden />
                    {formatDateTimeValue(detail.expiresAt)}
                  </span>
                </InfoRow>
              ) : null}
              <InfoRow label="Loại hình">
                {categoryLabel(detail.category)}
              </InfoRow>
              <InfoRow label="Mã tin">#{detail.id}</InfoRow>
            </dl>
          </section>

          <section className="surface-panel space-y-3 p-4">
            <h2 className="text-sm font-semibold text-foreground">
              Liên hệ
            </h2>
            <div className="space-y-2 text-sm">
              <p className="flex items-center gap-2 font-medium text-foreground">
                <UserRound
                  className="size-4 text-muted-foreground"
                  strokeWidth={1.8}
                  aria-hidden
                />
                {detail.contactName}
              </p>
              <p className="flex items-center gap-2 text-muted-foreground">
                <Phone
                  className="size-4 text-muted-foreground"
                  strokeWidth={1.8}
                  aria-hidden
                />
                {detail.contactPhone}
              </p>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function InfoRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium text-foreground">{children}</dd>
    </div>
  );
}
