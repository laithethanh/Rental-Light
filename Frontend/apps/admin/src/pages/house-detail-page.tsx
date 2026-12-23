import { ApiError } from "@repo/api-client";
import { propertyTypeLabel } from "@repo/formatters";
import { PERMISSION_CODES } from "@repo/types";
import {
  Button,
  DateTimeText,
  DetailSection,
  ErrorState,
  ForbiddenState,
  KeyValueList,
  NotFoundState,
  PageHeader,
  StatusBadge,
  type KeyValueItem,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  CheckCircle2,
  ChevronRight,
  EyeOff,
  Info,
  RotateCcw,
  X,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  HouseConfirmDialog,
  type HouseConfirmKind,
} from "../components/houses/house-confirm-dialog";
import { HouseDetailSkeleton } from "../components/houses/house-detail-skeleton";
import { HouseGallery } from "../components/houses/house-gallery";
import {
  HouseReasonDialog,
  type HouseReasonDialogKind,
} from "../components/houses/house-reason-dialog";
import { adminPropertyApi } from "../lib/admin-property-api";
import { getHouseReviewErrorCode } from "../lib/house-review-mutations";
import { adminKeys } from "../lib/query-keys";

const nonEmptyText = (value: string | null | undefined): string | null => {
  if (value === null || value === undefined) return null;

  return value.trim() === "" ? null : value;
};

function DetailBreadcrumb({ houseName }: { houseName?: string }) {
  return (
    <>
      <Link
        to="/houses"
        className="transition-colors hover:text-foreground"
      >
        Duyệt nhà
      </Link>
      <ChevronRight className="size-3.5" aria-hidden />
      <span className="max-w-[220px] truncate text-foreground">
        {houseName ?? "Chi tiết"}
      </span>
    </>
  );
}

const parseHouseId = (value: string | undefined): number | null => {
  if (value === undefined || !/^\d+$/.test(value)) return null;

  const parsed = Number(value);

  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
};

function InvalidHouseLink() {
  const navigate = useNavigate();

  return (
    <div>
      <PageHeader
        backTo="/houses"
        breadcrumb={<DetailBreadcrumb />}
        title="Liên kết không hợp lệ"
        description="Không thể xác định nhà cần xem."
      />
      <NotFoundState
        title="Liên kết không hợp lệ"
        message="Mã nhà không hợp lệ."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate("/houses")}
          >
            Về danh sách nhà
          </Button>
        }
      />
    </div>
  );
}

export function HouseDetailPage() {
  const { houseId: houseIdParam } = useParams<{ houseId: string }>();
  const houseId = parseHouseId(houseIdParam);

  if (houseId === null) {
    return <InvalidHouseLink />;
  }

  return <HouseDetailContent key={houseId} houseId={houseId} />;
}

function HouseDetailContent({ houseId }: { houseId: number }) {
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [reasonDialogKind, setReasonDialogKind] =
    useState<HouseReasonDialogKind | null>(null);
  const [confirmDialogKind, setConfirmDialogKind] =
    useState<HouseConfirmKind | null>(null);

  const query = useQuery({
    queryKey: adminKeys.house(houseId),
    queryFn: () => adminPropertyApi.getHouse(houseId),
  });

  if (query.isError) {
    const errorStatus =
      query.error instanceof ApiError ? query.error.status : undefined;
    const errorCode = getHouseReviewErrorCode(query.error);
    const isNotFound =
      errorStatus === 404 || errorCode === "HOUSE_NOT_FOUND";
    const isForbidden = errorStatus === 403;

    return (
      <div>
        <PageHeader
          backTo="/houses"
          breadcrumb={<DetailBreadcrumb />}
          title="Chi tiết nhà"
          description="Không thể tải thông tin nhà."
        />
        {isNotFound ? (
          <NotFoundState
            title="Không tìm thấy nhà"
            message="Nhà này không tồn tại hoặc đã bị xoá."
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/houses")}
              >
                Về danh sách nhà
              </Button>
            }
          />
        ) : isForbidden ? (
          <ForbiddenState
            permission={PERMISSION_CODES.HOUSE_REVIEW}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate("/houses")}
              >
                Về danh sách nhà
              </Button>
            }
          />
        ) : (
          <ErrorState
            title="Không thể tải chi tiết nhà"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        )}
      </div>
    );
  }

  if (query.isPending || query.data === undefined) {
    return <HouseDetailSkeleton />;
  }

  const { house, images, summary, landlord, reviewer } = query.data;
  const canReview = permissions.has(PERMISSION_CODES.HOUSE_REVIEW);
  const isPendingReview = house.listingStatus === "pending_review";
  const isPublished = house.listingStatus === "published";
  const isHiddenByAdmin =
    house.listingStatus === "hidden" && house.hiddenByAdmin;
  const isHiddenByLandlord =
    house.listingStatus === "hidden" && !house.hiddenByAdmin;
  const isRejected = house.listingStatus === "rejected";
  const isDraft = house.listingStatus === "draft";
  const hasActions =
    canReview && (isPendingReview || isPublished || isHiddenByAdmin);

  const rejectReason = nonEmptyText(house.rejectReason);
  const hiddenReason = nonEmptyText(house.hiddenReason);

  const houseItems: KeyValueItem[] = [
    { label: "Tên", value: house.name },
    { label: "Loại nhà", value: propertyTypeLabel(house.propertyType) },
    { label: "Slug", value: house.slug, mono: true },
    { label: "Số phòng", value: String(summary.roomsCount) },
    { label: "Dịch vụ", value: String(summary.servicesCount) },
    { label: "Lượt xem", value: String(house.viewCount) },
    {
      label: "Cập nhật lúc",
      value: <DateTimeText value={house.updatedAt} />,
    },
  ];

  const wardName = nonEmptyText(house.wardName);
  const districtName = nonEmptyText(house.districtName);
  const provinceName = nonEmptyText(house.provinceName);
  const latitude = nonEmptyText(house.latitude);
  const longitude = nonEmptyText(house.longitude);

  const addressItems: KeyValueItem[] = [
    { label: "Địa chỉ", value: house.address },
  ];

  if (wardName !== null) {
    addressItems.push({ label: "Phường/Xã", value: wardName });
  }
  if (districtName !== null) {
    addressItems.push({ label: "Quận/Huyện", value: districtName });
  }
  if (provinceName !== null) {
    addressItems.push({ label: "Tỉnh/Thành phố", value: provinceName });
  }
  if (latitude !== null) {
    addressItems.push({ label: "Vĩ độ", value: latitude, mono: true });
  }
  if (longitude !== null) {
    addressItems.push({ label: "Kinh độ", value: longitude, mono: true });
  }

  const reviewItems: KeyValueItem[] = [
    {
      label: "Trạng thái",
      value: (
        <StatusBadge domain="listing" status={house.listingStatus} />
      ),
    },
    {
      label: "Gửi lúc",
      value: <DateTimeText value={house.createdAt} />,
    },
  ];

  if (house.reviewedBy !== null) {
    const reviewerName = reviewer?.fullName ?? `Người dùng #${house.reviewedBy}`;

    reviewItems.push({
      label: "Duyệt bởi",
      value: (
        <Link
          to={`/users/${house.reviewedBy}`}
          title={reviewerName}
          className="rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {reviewerName}
        </Link>
      ),
    });
  }
  if (house.reviewedAt !== null) {
    reviewItems.push({
      label: "Duyệt lúc",
      value: <DateTimeText value={house.reviewedAt} />,
    });
  }
  if (rejectReason !== null) {
    reviewItems.push({
      label: "Lý do từ chối",
      value: <span className="whitespace-pre-wrap">{rejectReason}</span>,
    });
  }

  reviewItems.push({
    label: "Ẩn bởi admin",
    value: house.hiddenByAdmin ? "Có" : "Không",
  });

  if (hiddenReason !== null) {
    reviewItems.push({
      label: "Lý do ẩn",
      value: <span className="whitespace-pre-wrap">{hiddenReason}</span>,
    });
  }

  const description = nonEmptyText(house.description);
  const rules = nonEmptyText(house.rules);
  const parkingInfo = nonEmptyText(house.parkingInfo);
  const curfewInfo = nonEmptyText(house.curfewInfo);

  const detailItems: KeyValueItem[] = [];

  if (description !== null) {
    detailItems.push({
      label: "Mô tả",
      value: <span className="whitespace-pre-wrap">{description}</span>,
    });
  }
  if (rules !== null) {
    detailItems.push({
      label: "Quy định",
      value: <span className="whitespace-pre-wrap">{rules}</span>,
    });
  }
  if (parkingInfo !== null) {
    detailItems.push({
      label: "Thông tin gửi xe",
      value: <span className="whitespace-pre-wrap">{parkingInfo}</span>,
    });
  }
  if (curfewInfo !== null) {
    detailItems.push({
      label: "Giờ giới nghiêm",
      value: <span className="whitespace-pre-wrap">{curfewInfo}</span>,
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        backTo="/houses"
        breadcrumb={<DetailBreadcrumb houseName={house.name} />}
        title={
          <span className="flex min-w-0 items-center gap-3">
            <span
              className="grid size-10 shrink-0 place-items-center rounded-xl bg-admin-accent-soft text-admin-accent-strong"
              aria-hidden
            >
              <Building2 className="size-5" strokeWidth={1.9} />
            </span>
            <span className="min-w-0">
              <span className="block truncate">{house.name}</span>
              <span className="mt-0.5 block font-mono text-xs font-normal text-muted-foreground">
                #{house.id}
              </span>
            </span>
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="listing" status={house.listingStatus} />
            <span>
              Chủ trọ{" "}
              <Link
                to={`/users/${house.landlordId}`}
                title={landlord?.fullName ?? `Người dùng #${house.landlordId}`}
                className="rounded-sm font-medium text-foreground hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                {landlord?.fullName ?? `Người dùng #${house.landlordId}`}
              </Link>
            </span>
            <span>
              Gửi lúc <DateTimeText value={house.createdAt} />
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
                    className="border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/30"
                    onClick={() => setReasonDialogKind("reject")}
                  >
                    Từ chối
                  </Button>
                  <Button
                    size="md"
                    leftIcon={
                      <CheckCircle2 className="size-4" aria-hidden />
                    }
                    onClick={() => setConfirmDialogKind("approve")}
                  >
                    Duyệt nhà
                  </Button>
                </>
              ) : null}

              {isPublished ? (
                <Button
                  variant="outline"
                  size="md"
                  leftIcon={<EyeOff className="size-4" aria-hidden />}
                  className="border-destructive/40 text-destructive hover:border-destructive/60 hover:bg-destructive/10 hover:text-destructive focus-visible:ring-destructive/30"
                  onClick={() => setReasonDialogKind("hide")}
                >
                  Ẩn nhà
                </Button>
              ) : null}

              {isHiddenByAdmin ? (
                <Button
                  size="md"
                  leftIcon={<RotateCcw className="size-4" aria-hidden />}
                  onClick={() => setConfirmDialogKind("restore")}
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
            <p className="text-sm font-medium">Nhà đã bị từ chối</p>
            <p className="mt-0.5 break-words whitespace-pre-wrap">
              {rejectReason !== null
                ? `Lý do từ chối: ${rejectReason}. `
                : ""}
              Chủ trọ cần chỉnh sửa và gửi duyệt lại để hiển thị công khai.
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
              Nhà đang bị ẩn bởi quản trị viên
            </p>
            <p className="mt-0.5 break-words whitespace-pre-wrap">
              {hiddenReason !== null
                ? `Lý do ẩn: ${hiddenReason}. `
                : ""}
              Bỏ ẩn sẽ đưa nhà về trạng thái chờ duyệt nếu chủ trọ chưa
              được duyệt KYC.
            </p>
          </div>
        </div>
      ) : null}

      {isHiddenByLandlord ? (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="text-sm font-medium text-foreground">
              Nhà đang bị chủ trọ ẩn
            </p>
            <p className="mt-0.5">
              Chủ trọ đã tự ẩn nhà khỏi trang công khai. Quản trị viên không
              thể bỏ ẩn cho đến khi chủ trọ hiển thị lại.
            </p>
          </div>
        </div>
      ) : null}

      {isDraft ? (
        <div
          role="note"
          className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            <p className="text-sm font-medium text-foreground">
              Nhà đang ở bản nháp
            </p>
            <p className="mt-0.5">
              Chủ trọ chưa gửi nhà để duyệt. Nhà chỉ có thể được duyệt sau
              khi chủ trọ gửi duyệt.
            </p>
          </div>
        </div>
      ) : null}

      <HouseGallery
        images={images}
        onReload={() => void query.refetch()}
        reloading={query.isFetching}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <DetailSection
          title="Thông tin nhà"
          description="Thông tin cơ bản và số lượng phòng, dịch vụ của nhà."
        >
          <KeyValueList items={houseItems} />
        </DetailSection>

        <DetailSection
          title="Địa chỉ & vận hành"
          description="Vị trí nhà theo địa chỉ chủ trọ đã cung cấp."
        >
          <KeyValueList items={addressItems} />
        </DetailSection>
      </div>

      <DetailSection
        title="Kiểm duyệt & hiển thị"
        description="Trạng thái duyệt, người xử lý và lý do từ chối/ẩn (nếu có)."
      >
        <KeyValueList items={reviewItems} />
      </DetailSection>

      {detailItems.length > 0 ? (
        <DetailSection
          title="Mô tả & quy định"
          description="Nội dung chủ trọ cung cấp cho người thuê."
        >
          <KeyValueList items={detailItems} columns={1} />
        </DetailSection>
      ) : null}

      {reasonDialogKind !== null ? (
        <HouseReasonDialog
          open
          onOpenChange={(open) => {
            if (!open) setReasonDialogKind(null);
          }}
          houseId={house.id}
          houseName={house.name}
          kind={reasonDialogKind}
        />
      ) : null}

      {confirmDialogKind !== null ? (
        <HouseConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirmDialogKind(null);
          }}
          houseId={house.id}
          houseName={house.name}
          landlordId={house.landlordId}
          kind={confirmDialogKind}
        />
      ) : null}
    </div>
  );
}
