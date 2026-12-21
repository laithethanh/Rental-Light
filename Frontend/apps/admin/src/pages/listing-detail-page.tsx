import { ApiError } from "@repo/api-client";
import {
  categoryLabel,
  formatArea,
  formatMoney,
  listingOrderTypeLabel,
  tierLabel,
} from "@repo/formatters";
import {
  PERMISSION_CODES,
  type ListingOrder,
} from "@repo/types";
import {
  Button,
  DataTable,
  DateTimeText,
  DetailSection,
  EmptyState,
  ErrorState,
  ForbiddenState,
  KeyValueList,
  MediaGallery,
  NotFoundState,
  PageHeader,
  StatusBadge,
  type DataTableColumn,
  type KeyValueItem,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  ChevronRight,
  EyeOff,
  House,
  Info,
  LayoutList,
  RotateCcw,
  UserRound,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ListingConfirmDialog } from "../components/listings/listing-confirm-dialog";
import { ListingDetailSkeleton } from "../components/listings/listing-detail-skeleton";
import { ListingReasonDialog } from "../components/listings/listing-reason-dialog";
import { LISTING_CATEGORY_ICONS } from "../lib/listing-category-icons";
import { listingApi } from "../lib/listing-api";
import { getListingModerationErrorCode } from "../lib/listing-moderation-mutations";
import { adminKeys } from "../lib/query-keys";

const nonEmptyText = (value: string | null | undefined): string | null => {
  if (value === null || value === undefined) return null;

  return value.trim() === "" ? null : value;
};

const parseListingId = (value: string | undefined): number | null => {
  if (value === undefined || !/^\d+$/.test(value)) return null;

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

function DetailBreadcrumb({ listingTitle }: { listingTitle?: string }) {
  return (
    <>
      <Link
        to="/listings"
        className="transition-colors hover:text-foreground"
      >
        Duyệt tin
      </Link>
      <ChevronRight className="size-3.5" aria-hidden />
      <span className="max-w-[220px] truncate text-foreground">
        {listingTitle ?? "Chi tiết"}
      </span>
    </>
  );
}

function InvalidListingLink() {
  const navigate = useNavigate();

  return (
    <div>
      <PageHeader
        backTo="/listings"
        breadcrumb={<DetailBreadcrumb />}
        title="Liên kết không hợp lệ"
        description="Không thể xác định tin đăng cần xem."
      />
      <NotFoundState
        title="Liên kết không hợp lệ"
        message="Mã tin đăng không hợp lệ."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/listings")}
          >
            Về danh sách tin
          </Button>
        }
      />
    </div>
  );
}

export function ListingDetailPage() {
  const { listingId: listingIdParam } = useParams<{ listingId: string }>();
  const listingId = parseListingId(listingIdParam);

  if (listingId === null) {
    return <InvalidListingLink />;
  }

  return <ListingDetailContent key={listingId} listingId={listingId} />;
}

const DESTRUCTIVE_OUTLINE_CLASS =
  "border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/30";

function ListingDetailContent({ listingId }: { listingId: number }) {
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [reasonKind, setReasonKind] = useState<"reject" | "hide" | null>(null);
  const [confirmKind, setConfirmKind] = useState<"approve" | "restore" | null>(
    null,
  );
  const [brokenImageIds, setBrokenImageIds] = useState<ReadonlySet<number>>(
    () => new Set(),
  );

  const query = useQuery({
    queryKey: adminKeys.listing(listingId),
    queryFn: () => listingApi.getAdminDetail(listingId),
  });

  if (query.isError) {
    const errorStatus =
      query.error instanceof ApiError ? query.error.status : undefined;
    const errorCode = getListingModerationErrorCode(query.error);
    const isNotFound =
      errorStatus === 404 || errorCode === "LISTING_NOT_FOUND";
    const isForbidden = errorStatus === 403;

    return (
      <div>
        <PageHeader
          backTo="/listings"
          breadcrumb={<DetailBreadcrumb />}
          title="Chi tiết tin đăng"
          description="Không thể tải thông tin tin đăng."
        />
        {isNotFound ? (
          <NotFoundState
            title="Không tìm thấy tin đăng"
            message="Tin đăng này không tồn tại hoặc đã bị xoá."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/listings")}
              >
                Về danh sách tin
              </Button>
            }
          />
        ) : isForbidden ? (
          <ForbiddenState
            permission={PERMISSION_CODES.LISTING_MODERATE}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/listings")}
              >
                Về danh sách tin
              </Button>
            }
          />
        ) : (
          <ErrorState
            title="Không thể tải chi tiết tin đăng"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        )}
      </div>
    );
  }

  if (query.isPending || query.data === undefined) {
    return <ListingDetailSkeleton />;
  }

  const listing = query.data;
  const CategoryIcon = LISTING_CATEGORY_ICONS[listing.category];

  const orderedImages = [...listing.images].sort((a, b) => {
    if (Boolean(a.isPrimary) !== Boolean(b.isPrimary)) {
      return a.isPrimary ? -1 : 1;
    }
    const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.id - b.id;
  });
  const brokenImageIndexes = orderedImages
    .map((image, index) =>
      image.url === null || brokenImageIds.has(image.id) ? index + 1 : null,
    )
    .filter((index): index is number => index !== null);
  const imageWarning =
    brokenImageIndexes.length === 0
      ? null
      : `Có ${brokenImageIndexes.length}/${orderedImages.length} ảnh không hiển thị được (${brokenImageIndexes.map((index) => `Ảnh ${index}`).join(", ")}). Kiểm tra lại nội dung ảnh trước khi duyệt.`;
  const handleImageError = (image: { id: number }) => {
    setBrokenImageIds((current) => {
      if (current.has(image.id)) return current;
      const next = new Set(current);
      next.add(image.id);
      return next;
    });
  };

  const canModerate = permissions.has(PERMISSION_CODES.LISTING_MODERATE);
  const canViewAccounts = permissions.has(PERMISSION_CODES.ACCOUNTS_VIEW);
  const canReviewHouses = permissions.has(PERMISSION_CODES.HOUSE_REVIEW);

  const isPendingReview = listing.status === "pending_review";
  const isPublished = listing.status === "published";
  const isExpired = listing.status === "expired";
  const isRejected = listing.status === "rejected";
  const isHiddenByAdmin = listing.status === "hidden" && listing.hiddenByAdmin;
  const isHiddenByOwner = listing.status === "hidden" && !listing.hiddenByAdmin;

  const hasActions =
    canModerate &&
    (isPendingReview || isPublished || isExpired || isHiddenByAdmin);
  const houseId = listing.houseId;
  const canViewHouse = canReviewHouses && houseId !== null;
  const hasExtraLinks = canViewAccounts || canViewHouse;

  const rejectReason = nonEmptyText(listing.rejectReason);
  const hiddenReason = nonEmptyText(listing.hiddenReason);
  const description = nonEmptyText(listing.description);
  const wardName = nonEmptyText(listing.wardName);
  const districtName = nonEmptyText(listing.districtName);
  const provinceName = nonEmptyText(listing.provinceName);
  const latitude = nonEmptyText(listing.latitude);
  const longitude = nonEmptyText(listing.longitude);

  const listingItems: KeyValueItem[] = [
    { label: "Tiêu đề", value: listing.title },
    { label: "Loại tin", value: categoryLabel(listing.category) },
    {
      label: "Giá",
      value: formatMoney(listing.price, { unit: "tháng" }),
    },
    { label: "Cọc", value: formatMoney(listing.depositAmount) },
    { label: "Diện tích", value: formatArea(listing.area) },
    { label: "Địa chỉ", value: listing.address },
  ];

  if (wardName !== null) {
    listingItems.push({ label: "Phường/Xã", value: wardName });
  }
  if (districtName !== null) {
    listingItems.push({ label: "Quận/Huyện", value: districtName });
  }
  if (provinceName !== null) {
    listingItems.push({ label: "Tỉnh/TP", value: provinceName });
  }
  if (latitude !== null || longitude !== null) {
    listingItems.push({
      label: "Tọa độ",
      value: [latitude, longitude].filter((part) => part !== null).join(", "),
      mono: true,
    });
  }

  listingItems.push({
    label: "Liên hệ",
    value: `${listing.contactName} · ${listing.contactPhone}`,
  });
  listingItems.push({
    label: "Mô tả",
    value:
      description !== null ? (
        <span className="whitespace-pre-wrap">{description}</span>
      ) : undefined,
  });
  listingItems.push({
    label: "Tiện ích",
    value:
      listing.amenities.length > 0 ? (
        <span className="flex flex-wrap gap-1.5">
          {listing.amenities.map((amenity) => (
            <span
              key={amenity.id}
              className="inline-flex items-center rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-foreground"
            >
              {amenity.name}
            </span>
          ))}
        </span>
      ) : undefined,
  });

  const posterName = listing.poster?.fullName ?? `Người dùng #${listing.userId}`;
  const houseName =
    listing.house?.name ??
    (listing.houseId !== null ? `Nhà #${listing.houseId}` : null);
  const roomName =
    listing.room !== null
      ? `Phòng ${listing.room.roomNumber}`
      : listing.roomId !== null
        ? `Phòng #${listing.roomId}`
        : null;
  const reviewerName =
    listing.reviewer?.fullName ??
    (listing.reviewedBy !== null ? `Người dùng #${listing.reviewedBy}` : null);

  const posterItems: KeyValueItem[] = [
    {
      label: "Người đăng",
      value: canViewAccounts ? (
        <Link
          to={`/users/${listing.userId}`}
          title={posterName}
          className="rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {posterName}
        </Link>
      ) : (
        posterName
      ),
    },
    {
      label: "Nhà",
      value:
        houseName === null
          ? undefined
          : canViewHouse && listing.houseId !== null ? (
              <Link
                to={`/houses/${listing.houseId}`}
                title={houseName}
                className="rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {houseName}
              </Link>
            ) : (
              houseName
            ),
    },
    {
      label: "Phòng",
      value: roomName ?? undefined,
    },
    {
      label: "Gói",
      value: `${tierLabel(listing.tier)}${
        listing.packageId === null
          ? ""
          : ` · ${listing.package?.name ?? `Gói #${listing.packageId}`} (#${listing.packageId})`
      }`,
    },
    { label: "Lượt xem", value: String(listing.viewCount) },
    {
      label: "Trạng thái",
      value: <StatusBadge domain="listing" status={listing.status} />,
    },
    {
      label: "Duyệt bởi",
      value:
        listing.reviewedBy === null || reviewerName === null ? undefined : (
          <Link
            to={`/users/${listing.reviewedBy}`}
            title={reviewerName}
            className="rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {reviewerName}
          </Link>
        ),
    },
    {
      label: "Duyệt lúc",
      value:
        listing.reviewedAt !== null ? (
          <DateTimeText value={listing.reviewedAt} />
        ) : undefined,
    },
    {
      label: "Lý do từ chối",
      value:
        rejectReason !== null ? (
          <span className="whitespace-pre-wrap">{rejectReason}</span>
        ) : undefined,
    },
    {
      label: "Ẩn bởi admin",
      value: listing.hiddenByAdmin ? "Có" : "Không",
    },
    {
      label: "Lý do ẩn",
      value:
        hiddenReason !== null ? (
          <span className="whitespace-pre-wrap">{hiddenReason}</span>
        ) : undefined,
    },
  ];

  const orderColumns: DataTableColumn<ListingOrder>[] = [
    {
      key: "orderCode",
      header: "Mã đơn",
      width: "150px",
      cell: (order) => (
        <span
          className="font-mono text-xs font-medium text-foreground"
          title={order.orderCode}
        >
          {order.orderCode}
        </span>
      ),
    },
    {
      key: "orderType",
      header: "Loại",
      width: "110px",
      cell: (order) => (
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-foreground">
            {listingOrderTypeLabel(order.orderType)}
          </p>
          {order.orderType === "boost" && order.boostDays !== null ? (
            <p className="text-[11px] text-muted-foreground">
              {order.boostDays} ngày
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: "package",
      header: "Gói",
      width: "130px",
      cell: (order) => (
        <div className="space-y-0.5">
          <p className="text-xs font-medium text-foreground">
            {tierLabel(order.tier)}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            #{order.packageId} · {order.durationDays} ngày
          </p>
        </div>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      width: "150px",
      cell: (order) => (
        <StatusBadge domain="listing_order" status={order.status} />
      ),
    },
    {
      key: "totalAmount",
      header: "Số tiền",
      align: "right",
      cell: (order) => (
        <span
          className="font-medium whitespace-nowrap text-foreground tabular-nums"
          title={`Gói ${formatMoney(order.amount)} · VAT ${formatMoney(order.vatAmount)}`}
        >
          {formatMoney(order.totalAmount)}
        </span>
      ),
    },
    {
      key: "createdAt",
      header: "Tạo lúc",
      width: "150px",
      cell: (order) => (
        <DateTimeText
          value={order.createdAt}
          className="text-xs text-muted-foreground"
        />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        backTo="/listings"
        breadcrumb={<DetailBreadcrumb listingTitle={listing.title} />}
        title={
          <span className="flex min-w-0 items-center gap-3">
            <span
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-admin-accent-soft text-admin-accent-strong"
              aria-hidden
            >
              <CategoryIcon className="size-5" strokeWidth={1.9} />
            </span>
            <span className="min-w-0">
              <span className="block truncate" title={listing.title}>
                {listing.title}
              </span>
              <span className="mt-0.5 block font-mono text-xs font-normal text-muted-foreground">
                #{listing.id}
              </span>
            </span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="listing" status={listing.status} />
            <span>{categoryLabel(listing.category)}</span>
            <span>
              Gói {tierLabel(listing.tier)}
              {listing.packageId !== null
                ? ` · #${listing.packageId}`
                : ""}
            </span>
            <span>
              Hết hạn{" "}
              <DateTimeText value={listing.expiresAt} mode="date" />
            </span>
          </span>
        }
        actions={
          hasActions ? (
            <>
              {isPendingReview ? (
                <>
                  <Button
                    variant="outline"
                    size="md"
                    leftIcon={<X className="size-4" aria-hidden />}
                    className={DESTRUCTIVE_OUTLINE_CLASS}
                    onClick={() => setReasonKind("reject")}
                  >
                    Từ chối
                  </Button>
                  <Button
                    size="md"
                    leftIcon={
                      <CheckCircle2 className="size-4" aria-hidden />
                    }
                    onClick={() => setConfirmKind("approve")}
                  >
                    Duyệt
                  </Button>
                </>
              ) : null}

              {isPublished || isExpired ? (
                <Button
                  variant="outline"
                  size="md"
                  leftIcon={<EyeOff className="size-4" aria-hidden />}
                  className={DESTRUCTIVE_OUTLINE_CLASS}
                  onClick={() => setReasonKind("hide")}
                >
                  Ẩn tin
                </Button>
              ) : null}

              {isHiddenByAdmin ? (
                <Button
                  size="md"
                  leftIcon={<RotateCcw className="size-4" aria-hidden />}
                  onClick={() => setConfirmKind("restore")}
                >
                  Bỏ ẩn
                </Button>
              ) : null}
            </>
          ) : undefined
        }
        className="pb-2"
      />

      {isRejected ? (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-border bg-status-red-bg px-4 py-3 text-xs leading-relaxed text-status-red-fg"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="text-sm font-medium">Tin đăng đã bị từ chối</p>
            <p className="mt-0.5 break-words whitespace-pre-wrap">
              {rejectReason !== null
                ? `Lý do từ chối: ${rejectReason}. `
                : ""}
              Chủ tin cần chỉnh sửa và gửi duyệt lại để hiển thị công khai.
            </p>
          </div>
        </div>
      ) : null}

      {isHiddenByAdmin ? (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-border bg-status-yellow-bg px-4 py-3 text-xs leading-relaxed text-status-yellow-fg"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="text-sm font-medium">
              Tin đang bị ẩn bởi quản trị viên
            </p>
            <p className="mt-0.5 break-words whitespace-pre-wrap">
              {hiddenReason !== null
                ? `Lý do ẩn: ${hiddenReason}. `
                : ""}
              Bỏ ẩn sẽ hiển thị công khai trở lại nếu tin còn hạn; nếu{" "}
              <code className="rounded bg-status-yellow-fg/10 px-1 py-0.5 font-mono text-[11px]">
                expiresAt
              </code>{" "}
              đã qua, tin sẽ chuyển sang trạng thái hết hạn.
            </p>
          </div>
        </div>
      ) : null}

      {isHiddenByOwner ? (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="text-sm font-medium text-foreground">
              Tin đang bị chủ tin tự ẩn
            </p>
            <p className="mt-0.5">
              Chủ tin đã tự ẩn tin khỏi trang công khai. Quản trị viên không
              thể bỏ ẩn cho đến khi chủ tin hiển thị lại.
            </p>
          </div>
        </div>
      ) : null}

      {imageWarning !== null ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-border bg-status-yellow-bg px-4 py-3 text-xs leading-relaxed text-status-yellow-fg"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{imageWarning}</span>
        </div>
      ) : null}

      <MediaGallery
        images={listing.images}
        title="Ảnh tin"
        description="Ảnh được tải qua liên kết ký có thời hạn. Bấm vào ảnh để phóng to."
        altPrefix="Ảnh tin"
        primaryBadgeLabel="Ảnh chính"
        emptyTitle="Chưa có ảnh"
        emptyDescription="Tin đăng này chưa có ảnh nào."
        reloadLabel="Tải lại ảnh"
        onReload={() => void query.refetch()}
        reloading={query.isFetching}
        onImageError={handleImageError}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <DetailSection
          title="Thông tin tin"
          description="Nội dung và thông tin liên hệ chủ tin đã cung cấp."
        >
          <KeyValueList items={listingItems} columns={1} />
        </DetailSection>

        <DetailSection
          title="Người đăng & gói"
          description="Thông tin người đăng, gói đăng tin và trạng thái kiểm duyệt."
          actions={
            hasExtraLinks ? (
              <>
                {canViewAccounts ? (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<UserRound className="size-3.5" aria-hidden />}
                    onClick={() => navigate(`/users/${listing.userId}`)}
                  >
                    Xem chủ trọ
                  </Button>
                ) : null}
                {canViewHouse && houseId !== null ? (
                  <Button
                    variant="outline"
                    size="sm"
                    leftIcon={<House className="size-3.5" aria-hidden />}
                    onClick={() => navigate(`/houses/${houseId}`)}
                  >
                    Xem nhà
                  </Button>
                ) : null}
              </>
            ) : undefined
          }
        >
          <KeyValueList items={posterItems} columns={2} />
        </DetailSection>
      </div>

      <section>
        <div className="mb-3">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Đơn đăng tin
            <span className="font-normal text-muted-foreground tabular-nums">
              {" "}
              ({listing.orders.length})
            </span>
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            Các đơn thanh toán gói đăng tin và đẩy tin của tin đăng này.
          </p>
        </div>

        <DataTable
          columns={orderColumns}
          rows={listing.orders}
          rowKey={(order) => order.id}
          ariaLabel="Đơn đăng tin của tin đăng"
          empty={
            <EmptyState
              compact
              icon={<LayoutList className="size-4" strokeWidth={1.8} />}
              title="Chưa có đơn đăng tin"
              description="Tin đăng này chưa có giao dịch thanh toán gói nào."
            />
          }
        />
      </section>

      {reasonKind !== null ? (
        <ListingReasonDialog
          open
          onOpenChange={(open) => {
            if (!open) setReasonKind(null);
          }}
          listingId={listing.id}
          listingTitle={listing.title}
          kind={reasonKind}
        />
      ) : null}

      {confirmKind !== null ? (
        <ListingConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmKind(null);
          }}
          listingId={listing.id}
          listingTitle={listing.title}
          kind={confirmKind}
          packageId={listing.packageId}
          category={listing.category}
          imageWarning={confirmKind === "approve" ? imageWarning : null}
        />
      ) : null}
    </div>
  );
}
