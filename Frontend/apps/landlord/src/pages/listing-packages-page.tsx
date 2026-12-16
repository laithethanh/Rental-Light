import { categoryLabel } from "@repo/formatters";
import type { ListingCategory } from "@repo/types";
import { Button, EmptyState, Skeleton } from "@repo/ui";
import { Select } from "../components/ui/select";
import { useQuery } from "@tanstack/react-query";
import { PackageOpen, Plus, ReceiptText, RefreshCw, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PackageCard } from "../components/listings/package-card";
import {
  LISTING_CATEGORIES,
  isListingCategoryValue,
} from "../components/listings/listing-utils";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { usePermissions } from "../hooks/use-permissions";
import { listingApi } from "../lib/listing-api";
import { PERMISSION_CODES } from "../lib/permissions";
import { queryKeys } from "../lib/query-keys";

function PackageGridSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      <span className="sr-only">Đang tải danh sách gói...</span>
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="space-y-4 rounded-2xl border border-border bg-card p-4"
        >
          <div className="space-y-2">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-6 w-2/5" />
            <Skeleton className="h-3 w-4/5" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListingPackagesPage() {
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [category, setCategory] = useState<ListingCategory | "">("");

  const canView = permissions.has(PERMISSION_CODES.LISTING_VIEW);
  const canCreate = permissions.has(PERMISSION_CODES.LISTING_CREATE);

  const catalogQuery = useQuery({
    queryKey: queryKeys.listingPackages(category === "" ? undefined : category),
    queryFn: () =>
      listingApi.getListingPackages(category === "" ? undefined : category),
    enabled: canView,
    staleTime: 60_000,
  });

  if (permissions.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  if (permissions.isError) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Gói đăng tin"
          eyebrow="Tiếp thị"
          description="Tham khảo các gói hiển thị tin đăng và giá đẩy tin đang áp dụng."
        />
        <ErrorBlock
          title="Không thể tải quyền truy cập"
          error={permissions.error}
          onRetry={permissions.refetch}
        />
      </div>
    );
  }

  if (!canView) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Gói đăng tin"
          eyebrow="Tiếp thị"
          description="Tham khảo các gói hiển thị tin đăng và giá đẩy tin đang áp dụng."
        />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Bạn không có quyền xem gói đăng tin"
          description="Liên hệ chủ tài khoản để được cấp quyền xem gói đăng tin."
        />
      </div>
    );
  }

  const catalog = catalogQuery.data;
  const packages = catalog?.packages ?? [];
  const vatPercent = catalog?.vatPercent ?? "0";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Gói đăng tin"
        eyebrow="Tiếp thị"
        breadcrumbs={[{ label: "Gói tin đăng" }]}
        description="Tham khảo các gói hiển thị tin đăng và giá đẩy tin đang áp dụng. Gói được mua khi tạo, gia hạn hoặc đẩy tin."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="md"
              loading={catalogQuery.isFetching}
              onClick={() => void catalogQuery.refetch()}
              leftIcon={
                catalogQuery.isFetching ? undefined : (
                  <RefreshCw className="size-4" strokeWidth={1.9} aria-hidden />
                )
              }
            >
              Làm mới
            </Button>
            {canCreate ? (
              <Button
                type="button"
                size="md"
                onClick={() => navigate("/listings/new")}
                leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
              >
                Tạo tin đăng
              </Button>
            ) : null}
          </>
        }
      />

      <div className="surface-panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="flex items-start gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
            <ReceiptText className="size-4" strokeWidth={1.9} aria-hidden />
          </span>
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Giá hiển thị đã bao gồm VAT {vatPercent}%. Gói đăng tin được gắn với
            từng tin đăng; bạn chọn gói và thanh toán qua VNPay khi tạo, gia hạn
            hoặc đẩy tin.
          </p>
        </div>
        <Select
          aria-label="Lọc gói theo loại hình"
          className="w-full sm:w-56"
          value={category}
          onChange={(event) => {
            const next = event.target.value;
            setCategory(isListingCategoryValue(next) ? next : "");
          }}
          disabled={catalogQuery.isFetching && packages.length === 0}
        >
          <option value="">Tất cả loại hình</option>
          {LISTING_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {categoryLabel(item)}
            </option>
          ))}
        </Select>
      </div>

      {catalogQuery.isLoading ? (
        <PackageGridSkeleton />
      ) : catalogQuery.isError ? (
        <ErrorBlock
          title="Không thể tải danh sách gói"
          error={catalogQuery.error}
          onRetry={() => void catalogQuery.refetch()}
          retrying={catalogQuery.isFetching}
        />
      ) : packages.length === 0 ? (
        <EmptyState
          icon={<PackageOpen className="size-5" strokeWidth={1.8} aria-hidden />}
          title={
            category === ""
              ? "Chưa có gói đăng tin khả dụng"
              : `Chưa có gói cho ${categoryLabel(category).toLowerCase()}`
          }
          description={
            category === ""
              ? "Quản trị viên chưa cấu hình gói đăng tin. Vui lòng thử lại sau."
              : "Thử chọn loại hình khác hoặc xem tất cả loại hình để tham khảo các gói hiện có."
          }
          action={
            category !== "" ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setCategory("")}
              >
                Xem tất cả loại hình
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div
          aria-busy={catalogQuery.isFetching}
          className={
            catalogQuery.isFetching
              ? "grid gap-4 opacity-70 transition-opacity sm:grid-cols-2 xl:grid-cols-3"
              : "grid gap-4 transition-opacity sm:grid-cols-2 xl:grid-cols-3"
          }
        >
          {packages.map((pkg) => (
            <PackageCard
              key={pkg.id}
              pkg={pkg}
              vatPercent={vatPercent}
              mode="catalog"
            />
          ))}
        </div>
      )}

      <p className="text-xs leading-relaxed text-muted-foreground">
        Cần chọn gói cho một tin cụ thể? Mở trang Tin đăng và dùng nút Gửi duyệt,
        Gia hạn hoặc Đẩy tin trên tin đăng tương ứng.
      </p>
    </div>
  );
}
