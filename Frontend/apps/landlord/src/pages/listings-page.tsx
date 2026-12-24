import type {
  ListingCategory,
  ListingOrderResult,
  ListingStatus,
  MyListing,
  MyListingListQuery,
} from "@repo/types";
import {
  clearStoredListingOrder,
  getStoredListingOrder,
} from "@repo/api-client";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Pagination,
  Skeleton,
  toast,
} from "@repo/ui";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Megaphone,
  Plus,
  RefreshCw,
  SearchX,
  ShieldAlert,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ListingCard } from "../components/listings/listing-card";
import { ListingFilters } from "../components/listings/listing-filters";
import { ListingOrderResultDialog } from "../components/listings/listing-order-result-dialog";
import { PackagePickerSheet } from "../components/listings/package-picker-sheet";
import {
  LISTING_STATUS_OPTIONS,
  isEditableListingStatus,
  isListingCategory,
  isListingStatus,
} from "../components/listings/listing-utils";
import { PageHeader } from "../components/ui/page-header";
import { StatusTabs } from "../components/ui/status-tabs";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { usePermissions } from "@repo/ui/vite";
import { getActionErrorMessage } from "../lib/errors";
import { listingApi } from "../lib/listing-api";
import { PERMISSION_CODES } from "@repo/types";
import { queryKeys } from "../lib/query-keys";

const PAGE_LIMIT = 9;
const SEARCH_DEBOUNCE_MS = 350;

const STATUS_TABS = [
  { value: "all", label: "Tất cả" },
  ...LISTING_STATUS_OPTIONS,
];

type StatusFilter = "all" | ListingStatus;

type PackageSheetState = {
  listing: MyListing;
  mode: "new" | "renew" | "boost";
};

function ListingGridSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      <span className="sr-only">Đang tải tin đăng...</span>
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-2xl border border-border bg-card"
        >
          <Skeleton rounded="lg" className="aspect-[16/9] w-full rounded-none" />
          <div className="space-y-3 p-4">
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-3 w-1/2" />
            <Skeleton className="h-5 w-2/5" />
            <div className="flex gap-2 border-t border-border pt-3">
              <Skeleton rounded="lg" className="h-8 w-24" />
              <Skeleton rounded="lg" className="h-8 w-20" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function ListingsPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const permissions = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const rawStatus = searchParams.get("status");
  const status: StatusFilter = isListingStatus(rawStatus) ? rawStatus : "all";
  const rawCategory = searchParams.get("category");
  const category: ListingCategory | "" = isListingCategory(rawCategory)
    ? rawCategory
    : "";
  const searchFromUrl = (searchParams.get("search") ?? "").trim();
  const pageParam = Number(searchParams.get("page") ?? "1");
  const page =
    Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1;

  const [searchInput, setSearchInput] = useState(searchFromUrl);
  const [deleteTarget, setDeleteTarget] = useState<MyListing | null>(null);
  const [packageSheet, setPackageSheet] = useState<PackageSheetState | null>(
    null,
  );
  const [orderResult, setOrderResult] = useState<ListingOrderResult | null>(
    null,
  );
  const [orderResultOpen, setOrderResultOpen] = useState(false);
  const [resumingId, setResumingId] = useState<number | null>(null);
  const orderCreatedFromSheetRef = useRef(false);

  const canView = permissions.has(PERMISSION_CODES.LISTING_VIEW);
  const canCreate = permissions.has(PERMISSION_CODES.LISTING_CREATE);
  const canUpdate = permissions.has(PERMISSION_CODES.LISTING_UPDATE);

  const queryParams: MyListingListQuery = {
    page,
    limit: PAGE_LIMIT,
    ...(status === "all" ? {} : { status }),
    ...(category === "" ? {} : { category }),
    ...(searchFromUrl === "" ? {} : { search: searchFromUrl }),
  };

  const listQuery = useQuery({
    queryKey: queryKeys.listingList({ ...queryParams }),
    queryFn: () => listingApi.listMyListings(queryParams),
    enabled: canView,
    placeholderData: keepPreviousData,
  });

  const sourcesQuery = useQuery({
    queryKey: queryKeys.listingSources(),
    queryFn: () => listingApi.listMyListingSources(),
    enabled: canCreate && canView,
    staleTime: 30_000,
  });

  const items = listQuery.data?.data ?? [];
  const pagination = listQuery.data?.pagination;
  const total = pagination?.total ?? 0;
  const totalPages = pagination?.totalPages ?? 0;
  const sources = sourcesQuery.data?.houses ?? [];
  const sourcesCount = sources.length;

  useEffect(() => {
    setSearchInput(searchFromUrl);
  }, [searchFromUrl]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed === searchFromUrl) return;
      const next = new URLSearchParams(searchParams);
      if (trimmed === "") next.delete("search");
      else next.set("search", trimmed);
      next.delete("page");
      setSearchParams(next, { replace: true });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput, searchFromUrl, searchParams, setSearchParams]);

  useEffect(() => {
    if (listQuery.isFetching || pagination === undefined || pagination === null) {
      return;
    }
    if (pagination.totalPages > 0 && page > pagination.totalPages) {
      const next = new URLSearchParams(searchParams);
      if (pagination.totalPages <= 1) next.delete("page");
      else next.set("page", String(pagination.totalPages));
      setSearchParams(next, { replace: true });
    }
  }, [
    listQuery.isFetching,
    pagination,
    page,
    searchParams,
    setSearchParams,
  ]);

  useEffect(() => {
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.listings() });
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [queryClient]);

  const invalidateListing = (listingId: number) => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.listings() });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.listing(listingId),
    });
  };

  const resumePayment = async (listing: MyListing) => {
    const stored = getStoredListingOrder(listing.id);
    if (stored === null) {
      toast.info(
        "Không tìm thấy phiên thanh toán trước đó. Đang kiểm tra lại trạng thái tin đăng.",
      );
      await listQuery.refetch();
      return;
    }

    setResumingId(listing.id);
    try {
      const result = await listingApi.createListingOrder(
        listing.id,
        { packageId: stored.packageId, type: stored.type },
        stored.idempotencyKey,
      );

      if (result.paymentUrl !== null) {
        window.location.assign(result.paymentUrl);
        return;
      }

      clearStoredListingOrder(listing.id);
      toast.info(
        "Đơn thanh toán đã hết hiệu lực hoặc đã được xử lý. Trạng thái tin đăng sẽ được cập nhật.",
      );
      invalidateListing(listing.id);
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể tiếp tục thanh toán gói tin",
          "tin đăng hoặc gói đăng tin",
        ),
      );
      invalidateListing(listing.id);
    } finally {
      setResumingId(null);
    }
  };

  const deleteMutation = useMutation({
    mutationFn: (listing: MyListing) => listingApi.deleteListing(listing.id),
    onSuccess: (_, listing) => {
      toast.success(
        listing.status === "pending_review"
          ? "Đã hủy tin đang chờ duyệt."
          : "Đã xóa tin đăng.",
      );
      setDeleteTarget(null);
      invalidateListing(listing.id);
    },
    onError: (error, listing) => {
      const action =
        listing.status === "pending_review"
          ? "Không thể hủy tin đang chờ duyệt"
          : "Không thể xóa tin đăng";
      toast.error(getActionErrorMessage(error, action, "tin đăng"));
      void queryClient.invalidateQueries({ queryKey: queryKeys.listings() });
    },
  });

  const visibilityMutation = useMutation({
    mutationFn: ({
      listing,
      hidden,
    }: {
      listing: MyListing;
      hidden: boolean;
    }) => listingApi.setVisibility(listing.id, hidden),
    onSuccess: (_, variables) => {
      toast.success(
        variables.hidden ? "Đã ẩn tin đăng." : "Đã hiện lại tin đăng.",
      );
      invalidateListing(variables.listing.id);
    },
    onError: (error, variables) => {
      const action = variables.hidden
        ? "Không thể ẩn tin đăng"
        : "Không thể hiện lại tin đăng";
      toast.error(getActionErrorMessage(error, action, "tin đăng"));
      invalidateListing(variables.listing.id);
    },
  });

  const submitMutation = useMutation({
    mutationFn: (listing: MyListing) => listingApi.submitListing(listing.id),
    onSuccess: (submitted) => {
      toast.success(
        submitted.status === "published"
          ? "Tin VIP đã được đăng ngay."
          : "Đã gửi duyệt tin đăng.",
      );
      invalidateListing(submitted.id);
    },
    onError: (error, listing) => {
      const message = getActionErrorMessage(
        error,
        "Không thể gửi duyệt tin đăng",
        "tin đăng hoặc gói đăng tin",
      );
      if (message.toLowerCase().includes("thanh toán")) {
        setPackageSheet({ listing, mode: "new" });
        toast.info("Tin đăng cần được thanh toán trước khi gửi duyệt.");
      } else {
        toast.error(message);
      }
      invalidateListing(listing.id);
    },
  });

  const handleStatusChange = (next: string) => {
    const nextParams = new URLSearchParams(searchParams);
    if (isListingStatus(next)) nextParams.set("status", next);
    else nextParams.delete("status");
    nextParams.delete("page");
    setSearchParams(nextParams, { replace: true });
  };

  const handleCategoryChange = (next: ListingCategory | "") => {
    const nextParams = new URLSearchParams(searchParams);
    if (next === "") nextParams.delete("category");
    else nextParams.set("category", next);
    nextParams.delete("page");
    setSearchParams(nextParams, { replace: true });
  };

  const resetFilters = () => {
    setSearchInput("");
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("search");
    nextParams.delete("category");
    nextParams.delete("page");
    setSearchParams(nextParams, { replace: true });
  };

  const resetAllFilters = () => {
    setSearchInput("");
    setSearchParams(new URLSearchParams(), { replace: true });
  };

  const handlePageChange = (nextPage: number) => {
    const nextParams = new URLSearchParams(searchParams);
    if (nextPage <= 1) nextParams.delete("page");
    else nextParams.set("page", String(nextPage));
    setSearchParams(nextParams, { replace: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (permissions.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  if (permissions.isError) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Tin đăng"
          eyebrow="Tiếp thị"
          description="Quản lý tin đăng cho thuê và gói đăng tin của bạn."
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
          title="Tin đăng"
          eyebrow="Tiếp thị"
          description="Quản lý tin đăng cho thuê và gói đăng tin của bạn."
        />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Bạn không có quyền xem tin đăng"
          description="Liên hệ chủ tài khoản để được cấp quyền quản lý tin đăng."
        />
      </div>
    );
  }

  const createDisabledReason = !canCreate
    ? "Bạn không có quyền tạo tin đăng."
    : sourcesQuery.isLoading
      ? "Đang kiểm tra nguồn nhà/phòng..."
      : sourcesCount === 0 && !sourcesQuery.isError
        ? "Bạn cần có ít nhất một nhà đã được duyệt trước khi tạo tin đăng."
        : undefined;
  const createDisabled = createDisabledReason !== undefined;
  const hasFilterBar = searchFromUrl !== "" || category !== "";
  const hasAnyFilter = hasFilterBar || status !== "all";

  const busyListingId = visibilityMutation.isPending
    ? (visibilityMutation.variables?.listing.id ?? null)
    : submitMutation.isPending
      ? (submitMutation.variables?.id ?? null)
      : deleteMutation.isPending
        ? (deleteMutation.variables?.id ?? null)
        : null;

  const emptyTitle = hasAnyFilter
    ? "Không tìm thấy tin đăng phù hợp"
    : "Chưa có tin đăng nào";
  const emptyDescription = hasAnyFilter
    ? "Thử thay đổi từ khóa, loại hình hoặc trạng thái để xem thêm kết quả."
    : canCreate
      ? sourcesCount === 0 && !sourcesQuery.isLoading && !sourcesQuery.isError
        ? "Bạn cần có ít nhất một nhà đã được duyệt trước khi tạo tin đăng đầu tiên."
        : "Tạo tin đăng đầu tiên để bắt đầu tiếp cận người thuê."
      : "Bạn chưa có tin đăng nào để theo dõi.";

  const emptyAction = hasAnyFilter ? (
    <Button type="button" variant="outline" size="sm" onClick={resetAllFilters}>
      Xóa bộ lọc
    </Button>
  ) : canCreate ? (
    sourcesCount === 0 && !sourcesQuery.isLoading && !sourcesQuery.isError ? (
      <Button
        type="button"
        size="sm"
        onClick={() => navigate("/houses")}
        leftIcon={<Building2 className="size-3.5" strokeWidth={1.9} aria-hidden />}
      >
        Quản lý nhà trọ
      </Button>
    ) : (
      <Button
        type="button"
        size="sm"
        onClick={() => navigate("/listings/new")}
        disabled={createDisabled}
        title={createDisabledReason}
        leftIcon={<Plus className="size-3.5" strokeWidth={2} aria-hidden />}
      >
        Tạo tin đăng
      </Button>
    )
  ) : undefined;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tin đăng"
        eyebrow="Tiếp thị"
        breadcrumbs={[{ label: "Tin đăng" }]}
        description="Quản lý tin cho thuê, gói đăng tin và trạng thái hiển thị trên sàn."
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="md"
              loading={listQuery.isFetching}
              onClick={() => void listQuery.refetch()}
              leftIcon={
                listQuery.isFetching ? undefined : (
                  <RefreshCw className="size-4" strokeWidth={1.9} aria-hidden />
                )
              }
            >
              Làm mới
            </Button>
            <Button
              type="button"
              size="md"
              onClick={() => navigate("/listings/new")}
              disabled={createDisabled}
              title={createDisabledReason}
              leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
            >
              Tạo tin đăng
            </Button>
          </>
        }
      />

      {canCreate && sourcesQuery.isError ? (
        <ErrorBlock
          compact
          title="Không thể tải nguồn nhà/phòng"
          error={sourcesQuery.error}
          onRetry={() => void sourcesQuery.refetch()}
          retrying={sourcesQuery.isFetching}
        />
      ) : null}

      {canCreate &&
      !sourcesQuery.isLoading &&
      !sourcesQuery.isError &&
      sourcesCount === 0 &&
      items.length > 0 ? (
        <div className="surface-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <Building2 className="size-4" strokeWidth={1.9} aria-hidden />
            </span>
            <div>
              <p className="text-sm font-semibold text-foreground">
                Chưa có nhà/phòng đủ điều kiện đăng tin
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Bạn cần ít nhất một nhà đã được duyệt trước khi tạo tin đăng
                mới.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => navigate("/houses")}
          >
            Quản lý nhà trọ
          </Button>
        </div>
      ) : null}

      <div className="surface-panel p-3 sm:p-4">
        <StatusTabs
          tabs={STATUS_TABS}
          value={status}
          onValueChange={handleStatusChange}
          ariaLabel="Lọc tin đăng theo trạng thái"
        />
      </div>

      <ListingFilters
        search={searchInput}
        category={category}
        onSearchChange={setSearchInput}
        onCategoryChange={handleCategoryChange}
        onReset={resetFilters}
        hasFilters={hasFilterBar}
        disabled={listQuery.isFetching && items.length === 0}
      />

      {listQuery.isLoading ? (
        <ListingGridSkeleton />
      ) : listQuery.isError ? (
        <ErrorBlock
          title="Không thể tải tin đăng"
          error={listQuery.error}
          onRetry={() => void listQuery.refetch()}
          retrying={listQuery.isFetching}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon={
            hasAnyFilter ? (
              <SearchX className="size-5" strokeWidth={1.8} aria-hidden />
            ) : (
              <Megaphone className="size-5" strokeWidth={1.8} aria-hidden />
            )
          }
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
        />
      ) : (
        <>
          <div
            aria-busy={listQuery.isFetching}
            className={
              listQuery.isFetching
                ? "grid gap-4 opacity-70 transition-opacity sm:grid-cols-2 xl:grid-cols-3"
                : "grid gap-4 transition-opacity sm:grid-cols-2 xl:grid-cols-3"
            }
          >
            {items.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                canUpdate={canUpdate}
                busy={busyListingId === listing.id}
                onEdit={() =>
                  navigate(
                    canUpdate && isEditableListingStatus(listing.status)
                      ? `/listings/${listing.id}/edit`
                      : `/listings/${listing.id}`,
                  )
                }
                onDelete={() => setDeleteTarget(listing)}
                onSubmit={() => submitMutation.mutate(listing)}
                onBoost={() =>
                  setPackageSheet({ listing, mode: "boost" })
                }
                onRenew={() =>
                  setPackageSheet({ listing, mode: "renew" })
                }
                onToggleVisibility={(hidden) =>
                  visibilityMutation.mutate({ listing, hidden })
                }
                onRefresh={() => void listQuery.refetch()}
                onResume={() => void resumePayment(listing)}
                resuming={resumingId === listing.id}
              />
            ))}
          </div>

          {total > 0 ? (
            <div className="surface-panel p-3 sm:p-4">
              <Pagination
                page={page}
                limit={pagination?.limit ?? PAGE_LIMIT}
                total={total}
                totalPages={totalPages > 0 ? totalPages : undefined}
                onPageChange={handlePageChange}
                itemLabel="tin đăng"
              />
            </div>
          ) : null}
        </>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleteMutation.isPending) setDeleteTarget(null);
        }}
        title={
          deleteTarget?.status === "pending_review"
            ? "Hủy tin đang chờ duyệt?"
            : "Xóa tin đăng?"
        }
        description={
          deleteTarget === null
            ? undefined
            : deleteTarget.status === "pending_review"
              ? `Tin "${deleteTarget.title}" sẽ được rút khỏi hàng chờ duyệt và chuyển sang trạng thái đã hủy.`
              : `Tin "${deleteTarget.title}" sẽ bị hủy và gỡ khỏi danh sách. Nếu chỉ muốn tạm ẩn, hãy dùng nút "Ẩn tin".`
        }
        confirmLabel={
          deleteTarget?.status === "pending_review" ? "Hủy tin" : "Xóa tin"
        }
        cancelLabel="Giữ lại"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={async () => {
          if (deleteTarget === null) return;
          await deleteMutation.mutateAsync(deleteTarget);
        }}
      />

      {packageSheet !== null ? (
        <PackagePickerSheet
          open
          onOpenChange={(open) => {
            if (open) return;
            if (orderCreatedFromSheetRef.current) {
              orderCreatedFromSheetRef.current = false;
              setPackageSheet(null);
              return;
            }
            setPackageSheet(null);
          }}
          mode={packageSheet.mode}
          category={packageSheet.listing.category}
          listingId={packageSheet.listing.id}
          listingTitle={packageSheet.listing.title}
          onOrderCreated={(result) => {
            orderCreatedFromSheetRef.current = true;
            setOrderResult(result);
            setOrderResultOpen(true);
          }}
        />
      ) : null}

      <ListingOrderResultDialog
        open={orderResultOpen}
        onOpenChange={(open) => {
          setOrderResultOpen(open);
          if (!open) setOrderResult(null);
        }}
        result={orderResult}
        onRefresh={() => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.listings() });
          if (orderResult !== null) {
            void queryClient.invalidateQueries({
              queryKey: queryKeys.listing(orderResult.order.listingId),
            });
          }
          setOrderResultOpen(false);
          setOrderResult(null);
        }}
        refreshing={listQuery.isFetching}
      />
    </div>
  );
}
