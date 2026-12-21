"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Eye,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  Trash2,
  X,
} from "lucide-react";
import type {
  ListingPackage,
  ListingPackageCatalog,
  ListingStatus,
  MyListing,
} from "@repo/types";
import { useApiQuery } from "@/hooks/use-api-query";
import { Alert } from "@/components/feedback/alert";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { listingApi } from "@/lib/api-domains";
import { createIdempotencyKey } from "@/lib/idempotency";
import {
  categoryLabel,
  LISTING_CATEGORY_META,
} from "@/lib/listing-categories";
import {
  clearStoredListingOrder,
  getStoredListingOrder,
} from "@/lib/listing-order-storage";
import { formatDate, formatMoney } from "@/lib/format";
import { getActionErrorMessage } from "@/lib/errors";
import { cn } from "@/lib/utils";

type OrderMode = "boost" | "renew";

type StatusMeta = { label: string; className: string };

const STATUS_META: Record<ListingStatus, StatusMeta> = {
  draft: { label: "Bản nháp", className: "bg-muted text-muted-foreground" },
  pending_payment: {
    label: "Chờ thanh toán",
    className: "bg-amber-100 text-amber-800",
  },
  pending_review: {
    label: "Chờ duyệt",
    className: "bg-indigo-100 text-indigo-800",
  },
  published: {
    label: "Đang hiển thị",
    className: "bg-status-green-bg text-status-green-fg",
  },
  rejected: { label: "Bị từ chối", className: "bg-destructive/10 text-destructive" },
  expired: { label: "Hết hạn", className: "bg-orange-100 text-orange-800" },
  hidden: { label: "Đã ẩn", className: "bg-muted text-muted-foreground" },
  canceled: { label: "Đã hủy", className: "bg-muted text-muted-foreground" },
};

const FILTERS: Array<{ value: "all" | ListingStatus; label: string }> = [
  { value: "all", label: "Tất cả" },
  { value: "draft", label: "Bản nháp" },
  { value: "pending_payment", label: "Chờ thanh toán" },
  { value: "pending_review", label: "Chờ duyệt" },
  { value: "published", label: "Đang hiển thị" },
  { value: "expired", label: "Hết hạn" },
  { value: "rejected", label: "Bị từ chối" },
];

export function MyListingsPage() {
  const { toast } = useToast();
  const [status, setStatus] = useState<"all" | ListingStatus>("all");
  const [deleteTarget, setDeleteTarget] = useState<MyListing | null>(null);
  const [orderTarget, setOrderTarget] = useState<{
    listing: MyListing;
    mode: OrderMode;
  } | null>(null);
  const [orderCatalog, setOrderCatalog] = useState<ListingPackageCatalog | null>(
    null,
  );
  const [orderLoading, setOrderLoading] = useState(false);
  const [orderBuying, setOrderBuying] = useState<number | null>(null);
  const [resumingId, setResumingId] = useState<number | null>(null);
  const queryClient = useQueryClient();

  const listQuery = useApiQuery(
    ["my-listings", status],
    () =>
      listingApi.listMine({
        page: 1,
        limit: 50,
        status: status === "all" ? undefined : status,
      }),
    { retry: false },
  );

  const items = listQuery.data?.data ?? [];
  const loading = listQuery.isLoading;

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["my-listings"] });

  const visibilityMutation = useMutation({
    mutationFn: (listing: MyListing) =>
      listingApi.setVisibility(listing.id, listing.status !== "hidden"),
    onSuccess: refresh,
    onError: (mutationError, listing) => {
      const action =
        listing.status === "hidden"
          ? "Không thể hiện tin đăng"
          : "Không thể ẩn tin đăng";

      toast({
        title: action,
        description: getActionErrorMessage(
          mutationError,
          action,
          `tin "${listing.title}"`,
        ),
        variant: "error",
      });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (listing: MyListing) => listingApi.remove(listing.id),
    onSuccess: () => {
      setDeleteTarget(null);
      void refresh();
    },
    onError: (mutationError, listing) => {
      setDeleteTarget(null);
      toast({
        title: "Không thể xoá tin đăng",
        description: getActionErrorMessage(
          mutationError,
          "Không thể xoá tin đăng",
          `tin "${listing.title}"`,
        ),
        variant: "error",
      });
    },
  });

  const busyId =
    visibilityMutation.isPending && visibilityMutation.variables
      ? visibilityMutation.variables.id
      : removeMutation.isPending && removeMutation.variables
        ? removeMutation.variables.id
        : null;

  const toggleVisibility = (listing: MyListing) => {
    visibilityMutation.mutate(listing);
  };

  const remove = (listing: MyListing) => {
    setDeleteTarget(listing);
  };

  const closeOrder = () => {
    setOrderTarget(null);
    setOrderCatalog(null);
    setOrderBuying(null);
  };

  const openOrder = async (listing: MyListing, mode: OrderMode) => {
    setOrderTarget({ listing, mode });
    setOrderCatalog(null);
    setOrderLoading(true);

    try {
      setOrderCatalog(await listingApi.packages(listing.category));
    } catch (orderError) {
      toast({
        title: "Không tải được bảng giá gói tin",
        description: `Tin "${listing.title}": ${getActionErrorMessage(
          orderError,
          "Không tải được bảng giá gói tin",
          "bảng giá",
        )}`,
        variant: "error",
      });
      setOrderTarget(null);
    } finally {
      setOrderLoading(false);
    }
  };

  const buyOrder = async (pkg: ListingPackage) => {
    if (orderTarget === null) return;

    setOrderBuying(pkg.id);

    try {
      const result = await listingApi.purchase(
        orderTarget.listing.id,
        pkg.id,
        createIdempotencyKey(),
        orderTarget.mode,
      );

      if (result.paymentUrl !== null) {
        window.location.assign(result.paymentUrl);
        return;
      }

      toast({
        title:
          orderTarget.mode === "boost"
            ? "Đơn đẩy tin chưa có cổng thanh toán"
            : "Đơn gia hạn chưa có cổng thanh toán",
        description:
          orderTarget.mode === "boost"
            ? "Đơn đẩy tin đã tạo nhưng chưa có cổng thanh toán. Vui lòng liên hệ hỗ trợ."
            : "Đơn gia hạn đã tạo nhưng chưa có cổng thanh toán. Vui lòng liên hệ hỗ trợ.",
        variant: "error",
      });
    } catch (orderError) {
      toast({
        title: "Không thể tạo đơn thanh toán gói tin",
        description: `Tin "${orderTarget.listing.title}": ${getActionErrorMessage(
          orderError,
          "Không thể tạo đơn thanh toán gói tin",
          "tin đăng hoặc gói tin",
        )}`,
        variant: "error",
      });
    } finally {
      setOrderBuying(null);
    }
  };

  const resumePayment = async (listing: MyListing) => {
    const stored = getStoredListingOrder(listing.id);

    if (stored === null) {
      toast({
        title: "Không tìm thấy thông tin thanh toán trước đó",
        description: `Đã kiểm tra lại trạng thái đơn của tin "${listing.title}".`,
        variant: "error",
      });
      await refresh();
      return;
    }

    setResumingId(listing.id);

    try {
      const result = await listingApi.purchase(
        listing.id,
        stored.packageId,
        stored.idempotencyKey,
        stored.type,
      );

      if (result.paymentUrl !== null) {
        window.location.assign(result.paymentUrl);
        return;
      }

      clearStoredListingOrder(listing.id);
      toast({
        title: "Đơn thanh toán đã hết hiệu lực hoặc đã được xử lý",
        description: `Trạng thái tin "${listing.title}" đã được cập nhật.`,
        variant: "error",
      });
      await refresh();
    } catch (resumeError) {
      toast({
        title: "Không thể tiếp tục thanh toán gói tin",
        description: `Tin "${listing.title}": ${getActionErrorMessage(
          resumeError,
          "Không thể tiếp tục thanh toán gói tin",
          "đơn thanh toán",
        )}`,
        variant: "error",
      });
    } finally {
      setResumingId(null);
    }
  };

  const orderMode = orderTarget?.mode ?? "boost";
  const orderPackages =
    orderMode === "boost"
      ? (orderCatalog?.packages.filter((pkg) => pkg.boostPrice !== null) ?? [])
      : (orderCatalog?.packages ?? []);
  const orderVatPercent = orderCatalog ? Number(orderCatalog.vatPercent) : 0;
  const orderTotal = (pkg: ListingPackage): string => {
    const raw =
      orderMode === "boost" ? (pkg.boostPrice?.price ?? null) : pkg.price;
    if (raw === null) return "0";
    const base = Number(raw);
    return String(Math.round(base * (1 + orderVatPercent / 100)));
  };

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Tin của tôi
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Quản lý tin đã đăng, theo dõi trạng thái thanh toán và hiển thị.
          </p>
        </div>
        <Link
          href="/dang-tin"
          className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          <Plus className="size-4" aria-hidden />
          Đăng tin mới
        </Link>
      </div>

      <div className="mt-5 flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => setStatus(filter.value)}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
              status === filter.value
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface-raised text-muted-foreground hover:text-foreground",
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {loading && (
        <div className="mt-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Đang tải tin đăng…
        </div>
      )}

      {!loading && listQuery.isError && (
        <Alert
          variant="destructive"
          title="Không tải được danh sách tin đăng"
          className="mt-5"
        >
          <p>
            {getActionErrorMessage(
              listQuery.error,
              "Không tải được danh sách tin đăng",
              "danh sách tin đăng",
            )}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void listQuery.refetch();
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </Alert>
      )}

      {!loading && !listQuery.isError && items.length === 0 && (
        <div className="mt-8 rounded-2xl border border-dashed border-border bg-surface-raised p-12 text-center">
          <p className="text-lg font-semibold text-foreground">
            Chưa có tin đăng
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Đăng tin đầu tiên để tiếp cận người thuê.
          </p>
          <Link
            href="/dang-tin"
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
          >
            <Plus className="size-4" aria-hidden />
            Đăng tin
          </Link>
        </div>
      )}

      {!loading && !listQuery.isError && items.length > 0 && (
        <ul className="mt-5 space-y-3">
          {items.map((listing) => {
            const meta = STATUS_META[listing.status];
            const busy = busyId === listing.id;
            const canView =
              listing.status === "published" || listing.status === "expired";

            return (
              <li
                key={listing.id}
                className="rounded-xl border border-border bg-surface-raised p-4 shadow-card"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                          meta.className,
                        )}
                      >
                        {meta.label}
                      </span>
                      <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-secondary-foreground">
                        {categoryLabel(listing.category)}
                      </span>
                      {listing.tier === "vip" && (
                        <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[11px] font-semibold text-amber-950">
                          VIP
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 line-clamp-1 text-base font-bold text-foreground">
                      {listing.title}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      {Number(listing.price).toLocaleString("vi-VN")} đ/tháng ·{" "}
                      {listing.address}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Eye className="size-3.5" aria-hidden />
                        {listing.viewCount.toLocaleString("vi-VN")} lượt xem
                      </span>
                      <span>
                        Tạo: {formatDate(listing.createdAt)}
                      </span>
                      {listing.expiresAt !== null && (
                        <span>Hết hạn: {formatDate(listing.expiresAt)}</span>
                      )}
                    </p>
                    {listing.rejectReason !== null && (
                      <p className="mt-2 rounded-lg bg-destructive/5 px-2.5 py-1.5 text-xs text-destructive">
                        Lý do từ chối: {listing.rejectReason}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {canView && (
                      <Link
                        href={`/tin/${listing.slug}`}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary/40"
                      >
                        Xem tin
                      </Link>
                    )}
                    {listing.status === "pending_payment" && (
                      <>
                        <button
                          type="button"
                          disabled={resumingId === listing.id}
                          onClick={() => void resumePayment(listing)}
                          className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
                        >
                          {resumingId === listing.id ? (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden />
                          ) : (
                            <RefreshCw className="size-3.5" aria-hidden />
                          )}
                          Thanh toán lại
                        </button>
                        <button
                          type="button"
                          disabled={resumingId === listing.id}
                          onClick={() => void refresh()}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50"
                        >
                          <RefreshCw className="size-3.5" aria-hidden />
                          Kiểm tra thanh toán
                        </button>
                      </>
                    )}
                    {listing.status === "published" && (
                      <>
                        <button
                          type="button"
                          onClick={() => void openOrder(listing, "renew")}
                          className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary/40"
                        >
                          <RefreshCw className="size-3.5" aria-hidden />
                          Gia hạn
                        </button>
                        <button
                          type="button"
                          onClick={() => void openOrder(listing, "boost")}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          <Rocket className="size-3.5" aria-hidden />
                          Đẩy tin
                        </button>
                      </>
                    )}
                    {(listing.status === "published" ||
                      listing.status === "expired" ||
                      listing.status === "hidden") && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void toggleVisibility(listing)}
                        className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary/40 disabled:opacity-50"
                      >
                        {listing.status === "hidden" ? "Hiện tin" : "Ẩn tin"}
                      </button>
                    )}
                    {listing.status !== "pending_payment" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void remove(listing)}
                        className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 px-3 py-1.5 text-xs font-medium text-destructive hover:bg-destructive/5 disabled:opacity-50"
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                        Xóa
                      </button>
                    )}
                    {(listing.status === "draft" ||
                      listing.status === "rejected" ||
                      listing.status === "expired") && (
                      <Link
                        href={`/dang-tin?listingId=${listing.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:bg-primary-hover"
                      >
                        <Pencil className="size-3.5" aria-hidden />
                        Đăng lại
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <p className="mt-4 text-xs text-muted-foreground">
        Có {LISTING_CATEGORY_META.length} loại hình đăng tin. Tin hết hạn vẫn
        hiển thị kèm cảnh báo cho người xem.
      </p>

      {orderTarget !== null && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={
            orderMode === "boost" ? "Đẩy tin nổi bật" : "Gia hạn tin đăng"
          }
        >
          <div className="w-full max-w-lg rounded-2xl border border-border bg-background p-5 shadow-pop">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  {orderMode === "boost" ? "Đẩy tin nổi bật" : "Gia hạn tin đăng"}
                </h2>
                <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
                  {orderTarget.listing.title}
                </p>
              </div>
              <button
                type="button"
                onClick={closeOrder}
                className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground"
                aria-label="Đóng"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            {orderLoading && (
              <div className="mt-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Đang tải bảng giá…
              </div>
            )}

            {!orderLoading && orderPackages.length === 0 && (
              <p className="mt-6 rounded-xl border border-dashed border-border bg-surface-raised p-6 text-center text-sm text-muted-foreground">
                {orderMode === "boost"
                  ? "Hiện chưa có gói đẩy tin khả dụng cho loại tin này."
                  : "Hiện chưa có gói gia hạn khả dụng cho loại tin này."}
              </p>
            )}

            {!orderLoading && orderPackages.length > 0 && (
              <ul className="mt-5 space-y-2">
                {orderPackages.map((pkg) => (
                  <li
                    key={pkg.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-raised p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {pkg.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {orderMode === "boost"
                          ? `Đẩy ${pkg.boostPrice?.durationDays ?? 0} ngày`
                          : `Gia hạn ${pkg.durationDays} ngày`}{" "}
                        · {formatMoney(orderTotal(pkg))} (đã gồm VAT)
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={orderBuying !== null}
                      onClick={() => void buyOrder(pkg)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
                    >
                      {orderBuying === pkg.id ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : orderMode === "boost" ? (
                        <Rocket className="size-3.5" aria-hidden />
                      ) : (
                        <RefreshCw className="size-3.5" aria-hidden />
                      )}
                      Thanh toán
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <p className="mt-4 text-xs text-muted-foreground">
              {orderMode === "boost"
                ? "Tin đẩy sẽ được ưu tiên hiển thị. Thanh toán qua VNPay."
                : "Tin sẽ được gia hạn thêm thời gian hiển thị sau khi thanh toán thành công. Thanh toán qua VNPay."}
            </p>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !removeMutation.isPending) setDeleteTarget(null);
        }}
        title="Xóa tin đăng?"
        description={
          deleteTarget === null
            ? undefined
            : `Tin "${deleteTarget.title}" sẽ bị gỡ khỏi hệ thống và không thể khôi phục. Nếu chỉ muốn tạm ẩn, hãy dùng nút "Ẩn tin".`
        }
        confirmLabel="Xóa tin"
        cancelLabel="Giữ lại"
        destructive
        loading={removeMutation.isPending}
        onConfirm={() => {
          if (deleteTarget !== null) removeMutation.mutate(deleteTarget);
        }}
      />
    </div>
  );
}
