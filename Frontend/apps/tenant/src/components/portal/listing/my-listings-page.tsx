"use client";

import Link from "next/link";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Eye,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Rocket,
  Trash2,
  X,
} from "lucide-react";
import { getApiErrorMessage } from "@repo/api-client";
import type {
  ListingPackage,
  ListingPackageCatalog,
  ListingStatus,
  MyListing,
} from "@repo/types";
import { useApiQuery } from "@/hooks/use-api-query";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { listingApi } from "@/lib/api-domains";
import { createIdempotencyKey } from "@/lib/idempotency";
import {
  categoryLabel,
  LISTING_CATEGORY_META,
} from "@/lib/listing-categories";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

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
  const [status, setStatus] = useState<"all" | ListingStatus>("all");
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MyListing | null>(null);
  const [boostTarget, setBoostTarget] = useState<MyListing | null>(null);
  const [boostCatalog, setBoostCatalog] = useState<ListingPackageCatalog | null>(
    null,
  );
  const [boostLoading, setBoostLoading] = useState(false);
  const [boostBuying, setBoostBuying] = useState<number | null>(null);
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
  const displayError =
    error ?? (listQuery.error ? getApiErrorMessage(listQuery.error) : null);

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["my-listings"] });

  const visibilityMutation = useMutation({
    mutationFn: (listing: MyListing) =>
      listingApi.setVisibility(listing.id, listing.status !== "hidden"),
    onMutate: () => setError(null),
    onSuccess: refresh,
    onError: (mutationError) => setError(getApiErrorMessage(mutationError)),
  });

  const removeMutation = useMutation({
    mutationFn: (listing: MyListing) => listingApi.remove(listing.id),
    onMutate: () => setError(null),
    onSuccess: () => {
      setDeleteTarget(null);
      void refresh();
    },
    onError: (mutationError) => {
      setError(getApiErrorMessage(mutationError));
      setDeleteTarget(null);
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

  const closeBoost = () => {
    setBoostTarget(null);
    setBoostCatalog(null);
    setBoostBuying(null);
  };

  const openBoost = async (listing: MyListing) => {
    setError(null);
    setBoostTarget(listing);
    setBoostCatalog(null);
    setBoostLoading(true);

    try {
      setBoostCatalog(await listingApi.packages(listing.category));
    } catch (boostError) {
      setError(getApiErrorMessage(boostError));
      setBoostTarget(null);
    } finally {
      setBoostLoading(false);
    }
  };

  const buyBoost = async (pkg: ListingPackage) => {
    if (boostTarget === null) return;

    setError(null);
    setBoostBuying(pkg.id);

    try {
      const result = await listingApi.purchase(
        boostTarget.id,
        pkg.id,
        createIdempotencyKey(),
        "boost",
      );

      if (result.paymentUrl !== null) {
        window.location.assign(result.paymentUrl);
        return;
      }

      setError(
        "Đơn đẩy tin đã tạo nhưng chưa có cổng thanh toán. Vui lòng liên hệ hỗ trợ.",
      );
    } catch (boostError) {
      setError(getApiErrorMessage(boostError));
    } finally {
      setBoostBuying(null);
    }
  };

  const boostPackages =
    boostCatalog?.packages.filter((pkg) => pkg.boostPrice !== null) ?? [];
  const boostVatPercent = boostCatalog ? Number(boostCatalog.vatPercent) : 0;
  const boostTotal = (pkg: ListingPackage): string => {
    if (pkg.boostPrice === null) return "0";
    const base = Number(pkg.boostPrice.price);
    return String(Math.round(base * (1 + boostVatPercent / 100)));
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

      {displayError !== null && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          {displayError}
        </div>
      )}

      {loading && (
        <div className="mt-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Đang tải tin đăng…
        </div>
      )}

      {!loading && items.length === 0 && (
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

      {!loading && items.length > 0 && (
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
                      <button
                        type="button"
                        onClick={() => void refresh()}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <RefreshCw className="size-3.5" aria-hidden />
                        Kiểm tra thanh toán
                      </button>
                    )}
                    {listing.status === "published" && (
                      <button
                        type="button"
                        onClick={() => void openBoost(listing)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <Rocket className="size-3.5" aria-hidden />
                        Đẩy tin
                      </button>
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

      {boostTarget !== null && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Đẩy tin nổi bật"
        >
          <div className="w-full max-w-lg rounded-2xl border border-border bg-background p-5 shadow-pop">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">Đẩy tin nổi bật</h2>
                <p className="mt-1 line-clamp-1 text-sm text-muted-foreground">
                  {boostTarget.title}
                </p>
              </div>
              <button
                type="button"
                onClick={closeBoost}
                className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-foreground"
                aria-label="Đóng"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>

            {boostLoading && (
              <div className="mt-8 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Đang tải bảng giá…
              </div>
            )}

            {!boostLoading && boostPackages.length === 0 && (
              <p className="mt-6 rounded-xl border border-dashed border-border bg-surface-raised p-6 text-center text-sm text-muted-foreground">
                Hiện chưa có gói đẩy tin khả dụng cho loại tin này.
              </p>
            )}

            {!boostLoading && boostPackages.length > 0 && (
              <ul className="mt-5 space-y-2">
                {boostPackages.map((pkg) => (
                  <li
                    key={pkg.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-raised p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {pkg.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Đẩy {pkg.boostPrice?.durationDays ?? 0} ngày ·{" "}
                        {formatMoney(boostTotal(pkg))} (đã gồm VAT)
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={boostBuying !== null}
                      onClick={() => void buyBoost(pkg)}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-50"
                    >
                      {boostBuying === pkg.id ? (
                        <Loader2 className="size-3.5 animate-spin" aria-hidden />
                      ) : (
                        <Rocket className="size-3.5" aria-hidden />
                      )}
                      Thanh toán
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <p className="mt-4 text-xs text-muted-foreground">
              Tin đẩy sẽ được ưu tiên hiển thị. Thanh toán qua VNPay.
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
