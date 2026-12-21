import { Button, EmptyState, Skeleton } from "@repo/ui";
import { useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, Info, RefreshCw, XCircle } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { SubscriptionAlert } from "../components/subscription/subscription-alert";
import { SubscriptionCard } from "../components/subscription/subscription-card";
import { PricingExplainer } from "../components/subscription/pricing-explainer";
import { InvoiceListSheet } from "../components/subscription/invoice-list-sheet";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock } from "../components/ui/states";
import { useLandlordSubscriptions } from "../hooks/use-landlord-subscriptions";
import { useHouseContext } from "../lib/house-context";
import { invalidateSubscriptionQueries } from "../lib/subscription";

const parseHouseId = (value: string | null): number | null => {
  if (value === null) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

function useSubscriptionFocusRefresh(activeHouseId: number | null): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    const refresh = () => {
      invalidateSubscriptionQueries(queryClient, activeHouseId);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") refresh();
    };

    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [queryClient, activeHouseId]);
}

export function SubscriptionBillingPage() {
  const queryClient = useQueryClient();
  const { houses } = useHouseContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const [returnCode] = useState<string | null>(() =>
    searchParams.get("vnp_ResponseCode"),
  );
  const [focusedHouseId, setFocusedHouseId] = useState<number | null>(() =>
    parseHouseId(searchParams.get("houseId")),
  );
  const [sheetHouseId, setSheetHouseId] = useState<number | null>(null);

  const {
    subscriptions,
    canView,
    isPermissionLoading,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useLandlordSubscriptions();

  useSubscriptionFocusRefresh(sheetHouseId);

  useEffect(() => {
    if (returnCode === null) return;

    invalidateSubscriptionQueries(queryClient);
    setSearchParams({}, { replace: true });
  }, [queryClient, returnCode, setSearchParams]);

  const houseById = useMemo(
    () => new Map(houses.map((house) => [house.id, house] as const)),
    [houses],
  );

  const hasPendingInvoices = useMemo(
    () =>
      subscriptions.some((subscription) =>
        subscription.invoices?.some((invoice) => invoice.status === "pending"),
      ),
    [subscriptions],
  );

  useEffect(() => {
    if (focusedHouseId === null || isLoading) return;
    const element = document.getElementById(
      `subscription-house-${focusedHouseId}`,
    );
    if (element !== null) {
      element.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [focusedHouseId, isLoading, subscriptions.length]);

  const handleRefresh = () => {
    invalidateSubscriptionQueries(queryClient, sheetHouseId);
    refetch();
  };

  const openInvoices = (houseId: number) => {
    setSheetHouseId(houseId);
  };

  const sheetHouse = sheetHouseId === null ? undefined : houseById.get(sheetHouseId);
  const sheetSubscription =
    sheetHouseId === null
      ? undefined
      : subscriptions.find((subscription) => subscription.houseId === sheetHouseId);

  const loading = isPermissionLoading || isLoading;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Gói quản lý"
        description="Phí quản lý được tính theo số phòng đang quản lý của mỗi nhà và thanh toán theo tháng."
        actions={
          <Button
            variant="outline"
            size="md"
            loading={isFetching}
            onClick={handleRefresh}
            leftIcon={
              isFetching ? undefined : (
                <RefreshCw className="size-4" strokeWidth={1.9} aria-hidden />
              )
            }
          >
            Làm mới
          </Button>
        }
      />

      {returnCode !== null ? (
        <div
          role="status"
          className={
            returnCode === "00"
              ? "flex flex-col gap-3 rounded-2xl border border-status-green-fg/30 bg-status-green-bg px-4 py-3 text-sm text-status-green-fg sm:flex-row sm:items-center sm:justify-between"
              : "flex items-start gap-3 rounded-2xl border border-status-red-fg/30 bg-status-red-bg px-4 py-3 text-sm text-status-red-fg"
          }
        >
          <div className="flex items-start gap-2.5">
            {returnCode === "00" ? (
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0"
                strokeWidth={1.9}
                aria-hidden
              />
            ) : (
              <XCircle
                className="mt-0.5 size-4 shrink-0"
                strokeWidth={1.9}
                aria-hidden
              />
            )}
            <div className="min-w-0">
              <p className="font-semibold">
                {returnCode === "00"
                  ? "Đã gửi yêu cầu thanh toán"
                  : "Giao dịch chưa hoàn tất"}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                {returnCode === "00"
                  ? "Hóa đơn sẽ được cập nhật khi cổng thanh toán xác nhận. Nếu bạn đã hoàn tất thanh toán, trạng thái có thể mất ít phút để cập nhật."
                  : "Giao dịch chưa thành công hoặc đã bị hủy. Bạn có thể thử thanh toán lại."}
              </p>
            </div>
          </div>
          {returnCode === "00" && hasPendingInvoices ? (
            <Button
              variant="outline"
              size="sm"
              loading={isFetching}
              onClick={handleRefresh}
              className="shrink-0 border-status-green-fg/30 bg-card/70 text-status-green-fg hover:bg-card"
              leftIcon={
                isFetching ? undefined : (
                  <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
                )
              }
            >
              Kiểm tra lại
            </Button>
          ) : null}
        </div>
      ) : null}

      {loading ? (
        <SubscriptionPageSkeleton />
      ) : !canView ? (
        <EmptyState
          icon={<Building2 className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Bạn không có quyền xem phí quản lý"
          description="Tài khoản của bạn chưa được cấp quyền xem gói quản lý. Vui lòng liên hệ bộ phận hỗ trợ nếu bạn cần truy cập."
        />
      ) : isError ? (
        <ErrorBlock
          title="Không thể tải thông tin phí quản lý"
          error={error}
          onRetry={handleRefresh}
          retrying={isFetching}
        />
      ) : subscriptions.length === 0 ? (
        <div className="space-y-4">
          <EmptySubscriptions
            hasHouses={houses.length > 0}
            refreshing={isFetching}
            onRefresh={handleRefresh}
          />
          <PricingExplainer />
        </div>
      ) : (
        <>
          <SubscriptionAlert
            subscriptions={subscriptions}
            houses={houses}
            showActiveNote
            onAction={(houseId) => {
              if (houseId === null) return;
              setFocusedHouseId(houseId);
              openInvoices(houseId);
            }}
          />

          <div className="grid gap-4 lg:grid-cols-2">
            {subscriptions.map((subscription) => (
              <SubscriptionCard
                key={subscription.id}
                subscription={subscription}
                house={houseById.get(subscription.houseId)}
                highlighted={focusedHouseId === subscription.houseId}
                onOpenInvoices={openInvoices}
                onPayNow={openInvoices}
              />
            ))}
          </div>

          <PricingExplainer />

          <p className="flex items-start gap-2 rounded-xl bg-muted px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
            <span>
              Bạn có thể thanh toán trực tuyến qua VNPay. Hóa đơn được cập nhật tự
              động sau khi cổng thanh toán xác nhận; nếu đã thanh toán nhưng chưa
              thấy cập nhật, vui lòng liên hệ bộ phận hỗ trợ kèm chứng từ.
            </span>
          </p>
        </>
      )}

      {sheetHouseId !== null ? (
        <InvoiceListSheet
          open
          onOpenChange={(open) => {
            if (!open) setSheetHouseId(null);
          }}
          houseId={sheetHouseId}
          houseName={sheetHouse?.name}
          fallbackSubscription={sheetSubscription}
        />
      ) : null}
    </div>
  );
}

function EmptySubscriptions({
  hasHouses,
  refreshing,
  onRefresh,
}: {
  hasHouses: boolean;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  return (
    <EmptyState
      icon={<Building2 className="size-5" strokeWidth={1.8} aria-hidden />}
      title={hasHouses ? "Chưa phát sinh phí quản lý" : "Chưa có phí quản lý"}
      description={
        hasHouses
          ? "Phí quản lý chỉ bắt đầu tính khi nhà có ít nhất một phòng. Thêm phòng vào nhà để hệ thống ghi nhận gói quản lý."
          : "Phí quản lý được tính theo số phòng đang quản lý của mỗi nhà. Hãy tạo nhà trọ và thêm phòng để bắt đầu."
      }
      action={
        <div className="flex flex-wrap items-center justify-center gap-2">
          {hasHouses ? (
            <Button
              variant="outline"
              size="sm"
              loading={refreshing}
              onClick={onRefresh}
              leftIcon={
                refreshing ? undefined : (
                  <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
                )
              }
            >
              Làm mới
            </Button>
          ) : null}
          <Link
            to="/houses"
            className="inline-flex h-8 items-center justify-center gap-2 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors outline-none hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <Building2 className="size-4" strokeWidth={1.9} aria-hidden />
            Quản lý nhà trọ
          </Link>
        </div>
      }
    />
  );
}

function SubscriptionPageSkeleton() {
  return (
    <div role="status" aria-busy="true" className="space-y-4">
      <span className="sr-only">Đang tải phí quản lý...</span>
      <Skeleton rounded="lg" className="h-16 w-full" />
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <div key={index} className="surface-panel space-y-4 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-2">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-3 w-52" />
              </div>
              <Skeleton rounded="full" className="h-5 w-24" />
            </div>
            <div className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-8 w-36" />
              <Skeleton className="h-3 w-44" />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Skeleton rounded="lg" className="h-16 w-full" />
              <Skeleton rounded="lg" className="h-16 w-full" />
            </div>
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
