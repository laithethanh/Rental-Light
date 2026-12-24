import type { ListingCategory, ListingOrderResult } from "@repo/types";
import { saveListingOrder } from "@repo/api-client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, EmptyState, Sheet, toast } from "@repo/ui";
import { AlertTriangle, CreditCard, PackageOpen } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getActionErrorMessage } from "../../lib/errors";
import { listingApi } from "../../lib/listing-api";
import { createIdempotencyKey } from "../../lib/idempotency";
import { queryKeys } from "../../lib/query-keys";
import { formatVnd } from "../../lib/format";
import { ErrorBlock, LoadingBlock } from "../ui/states";
import {
  PackageCard,
  packageDurationOf,
  packagePriceOf,
  packageTotalWithVat,
  type PackageMode,
} from "./package-card";

export interface PackagePickerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: PackageMode;
  category: ListingCategory;
  listingId: number;
  listingTitle?: string;
  onOrderCreated?: (result: ListingOrderResult) => void;
}

const MODE_TITLE: Record<PackageMode, string> = {
  new: "Chọn gói đăng tin",
  renew: "Gia hạn tin đăng",
  boost: "Đẩy tin nổi bật",
};

const MODE_DESCRIPTION: Record<PackageMode, string> = {
  new: "Chọn gói phù hợp để thanh toán và gửi duyệt tin đăng.",
  renew: "Gia hạn thêm thời gian hiển thị cho tin đăng đã hết hạn.",
  boost: "Đẩy tin đang hiển thị lên vị trí nổi bật trong thời gian ngắn.",
};

export function PackagePickerSheet({
  open,
  onOpenChange,
  mode,
  category,
  listingId,
  listingTitle,
  onOrderCreated,
}: PackagePickerSheetProps) {
  const queryClient = useQueryClient();
  const [selectedPackageId, setSelectedPackageId] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [submittingPackageId, setSubmittingPackageId] = useState<number | null>(
    null,
  );
  const idempotencyRef = useRef<{ signature: string; key: string } | null>(null);
  const redirectTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setSelectedPackageId(null);
    setSubmitError(null);
    setRedirecting(false);
    setSubmittingPackageId(null);
    if (redirectTimerRef.current !== null) {
      window.clearTimeout(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
  }, [open, mode, listingId, category]);

  useEffect(
    () => () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
        redirectTimerRef.current = null;
      }
    },
    [],
  );

  const catalogQuery = useQuery({
    queryKey: queryKeys.listingPackages(category),
    queryFn: () => listingApi.getListingPackages(category),
    enabled: open,
    staleTime: 60_000,
  });

  const packages = useMemo(() => {
    const list = catalogQuery.data?.packages ?? [];
    return mode === "boost"
      ? list.filter((item) => item.boostPrice !== null)
      : list;
  }, [catalogQuery.data, mode]);

  const selectedPackage =
    packages.find((item) => item.id === selectedPackageId) ?? null;
  const vatPercent = catalogQuery.data?.vatPercent ?? "0";

  const totals =
    selectedPackage !== null
      ? packageTotalWithVat(
          packagePriceOf(selectedPackage, mode),
          vatPercent,
        )
      : null;

  const orderMutation = useMutation({
    mutationFn: ({
      packageId,
      idempotencyKey,
    }: {
      packageId: number;
      idempotencyKey: string;
    }) =>
      listingApi.createListingOrder(
        listingId,
        { packageId, type: mode },
        idempotencyKey,
      ),
    onSuccess: async (result, variables) => {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.listing(listingId),
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.listings() });

      if (result.paymentUrl !== null) {
        saveListingOrder(listingId, {
          packageId: variables.packageId,
          idempotencyKey: variables.idempotencyKey,
          type: mode,
        });
        setRedirecting(true);
        window.location.assign(result.paymentUrl);
        if (redirectTimerRef.current !== null) {
          window.clearTimeout(redirectTimerRef.current);
        }
        redirectTimerRef.current = window.setTimeout(() => {
          redirectTimerRef.current = null;
          setRedirecting(false);
        }, 3000);
        return;
      }

      onOrderCreated?.(result);
      onOpenChange(false);
    },
    onError: (error) => {
      const message = getActionErrorMessage(
        error,
        "Không thể tạo đơn gói đăng tin",
        "tin đăng hoặc gói đăng tin",
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.listing(listingId) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.listings() });
      setSubmitError(message);
      toast.error(message);
    },
    onSettled: () => {
      setSubmittingPackageId(null);
    },
  });

  const handleSubmit = () => {
    if (selectedPackage === null || orderMutation.isPending) return;
    setSubmitError(null);
    setSubmittingPackageId(selectedPackage.id);

    const signature = `${listingId}:${mode}:${selectedPackage.id}`;
    if (idempotencyRef.current?.signature !== signature) {
      idempotencyRef.current = {
        signature,
        key: createIdempotencyKey(),
      };
    }

    orderMutation.mutate({
      packageId: selectedPackage.id,
      idempotencyKey: idempotencyRef.current.key,
    });
  };

  const busy = orderMutation.isPending || redirecting;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next && busy) return;
        onOpenChange(next);
      }}
      title={MODE_TITLE[mode]}
      description={
        listingTitle !== undefined
          ? `Tin: ${listingTitle}`
          : MODE_DESCRIPTION[mode]
      }
      width="lg"
      closeOnBackdrop={!busy}
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="text-xs text-muted-foreground">
            {totals !== null ? (
              <>
                Tổng thanh toán{" "}
                <span className="font-semibold text-foreground">
                  {formatVnd(totals.total)}
                </span>
                <span className="block text-[11px]">
                  Đã bao gồm VAT {vatPercent}%
                </span>
              </>
            ) : (
              "Chọn một gói để tiếp tục"
            )}
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onOpenChange(false)}
              disabled={busy}
            >
              Hủy
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSubmit}
              disabled={selectedPackage === null || busy}
              loading={orderMutation.isPending || redirecting}
              leftIcon={
                orderMutation.isPending || redirecting ? undefined : (
                  <CreditCard className="size-3.5" strokeWidth={1.9} aria-hidden />
                )
              }
            >
              {redirecting ? "Đang chuyển tới VNPay..." : "Thanh toán qua VNPay"}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
          {MODE_DESCRIPTION[mode]} Sau khi thanh toán thành công, trạng thái tin
          đăng sẽ tự động cập nhật. Nếu chưa thấy thay đổi, hãy quay lại và bấm
          &quot;Kiểm tra lại&quot;.
        </div>

        {catalogQuery.isLoading ? (
          <LoadingBlock label="Đang tải danh sách gói..." rows={3} />
        ) : catalogQuery.isError ? (
          <ErrorBlock
            error={catalogQuery.error}
            title="Không tải được danh sách gói"
            onRetry={() => void catalogQuery.refetch()}
            retrying={catalogQuery.isFetching}
          />
        ) : packages.length === 0 ? (
          <EmptyState
            icon={<PackageOpen className="size-5" strokeWidth={1.8} aria-hidden />}
            title={
              mode === "boost"
                ? "Chưa có gói đẩy tin khả dụng"
                : "Chưa có gói đăng tin khả dụng"
            }
            description={
              mode === "boost"
                ? "Quản trị viên chưa cấu hình giá đẩy tin cho danh mục này."
                : "Quản trị viên chưa cấu hình gói cho danh mục này. Vui lòng thử lại sau."
            }
            compact
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {packages.map((pkg) => (
              <PackageCard
                key={pkg.id}
                pkg={pkg}
                vatPercent={vatPercent}
                mode={mode}
                selected={pkg.id === selectedPackageId}
                disabled={busy}
                onSelect={() => {
                  setSelectedPackageId(pkg.id);
                  setSubmitError(null);
                }}
              />
            ))}
          </div>
        )}

        {selectedPackage !== null ? (
          <p className="text-xs text-muted-foreground">
            Gói đã chọn: {selectedPackage.name} ·{" "}
            {packageDurationOf(selectedPackage, mode)} ngày
            {submittingPackageId !== null && orderMutation.isPending
              ? " · Đang tạo đơn thanh toán..."
              : ""}
          </p>
        ) : null}

        {submitError !== null ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-xs leading-relaxed text-destructive"
          >
            <AlertTriangle
              className="mt-0.5 size-4 shrink-0"
              strokeWidth={1.9}
              aria-hidden
            />
            <p>{submitError}</p>
          </div>
        ) : null}
      </div>
    </Sheet>
  );
}
