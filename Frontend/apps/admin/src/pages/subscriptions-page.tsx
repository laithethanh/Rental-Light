import type { LandlordSubscription } from "@repo/types";
import { formatDate, formatMoney } from "@repo/formatters";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  RefreshCcw,
  X,
} from "lucide-react";
import { useState } from "react";
import { Modal } from "../components/modal";
import { StatusBadge } from "../components/status-badge";
import { cn } from "../lib/cn";
import { subscriptionApi } from "../lib/subscription-api";

const STATUS_TABS = [
  { value: "", label: "Tất cả" },
  { value: "active", label: "Đang hoạt động" },
  { value: "warning", label: "Sắp đến hạn" },
  { value: "locked", label: "Đã khoá" },
  { value: "canceled", label: "Đã huỷ" },
] as const;

export function SubscriptionsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<string>("");
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-subscriptions", page, status],
    queryFn: () =>
      subscriptionApi.listAdmin({
        page,
        limit: 20,
        status: status === "" ? undefined : (status as LandlordSubscription["status"]),
      }),
  });

  const sync = useMutation({
    mutationFn: () => subscriptionApi.sync(),
    onSuccess: (result) => {
      setNotice(`Đã đồng bộ ${result.synced} nhà.`);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["admin-subscriptions"] });
    },
    onError: () => {
      setNotice(null);
      setError("Đồng bộ thất bại. Vui lòng thử lại.");
    },
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const changeStatus = (value: string) => {
    setStatus(value);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value === "" ? "all" : tab.value}
              type="button"
              onClick={() => changeStatus(tab.value)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium transition",
                status === tab.value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={sync.isPending}
          onClick={() => sync.mutate()}
          className="inline-flex items-center gap-2 self-start rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover disabled:opacity-60"
        >
          {sync.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <RefreshCcw className="size-4" />
          )}
          Đồng bộ phí quản lý
        </button>
      </div>

      {notice ? (
        <div className="flex items-center justify-between rounded-lg bg-status-green-bg px-3 py-2 text-sm text-status-green-fg">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>
            <X className="size-4" />
          </button>
        </div>
      ) : null}
      {error ? (
        <div className="flex items-center justify-between rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        {query.isPending ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Đang tải dữ liệu…
          </div>
        ) : query.isError ? (
          <div className="py-16 text-center text-sm text-destructive">
            Không tải được danh sách phí quản lý.
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Chưa có nhà nào được tính phí quản lý.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-b border-border bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Nhà</th>
                  <th className="px-4 py-2.5 font-medium">Chủ trọ (ID)</th>
                  <th className="px-4 py-2.5 font-medium">Số phòng</th>
                  <th className="px-4 py-2.5 font-medium">Phí/tháng</th>
                  <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                  <th className="px-4 py-2.5 font-medium">Đến hạn</th>
                  <th className="px-4 py-2.5 text-right font-medium">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((subscription) => (
                  <tr key={subscription.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3 font-medium text-foreground">
                      #{subscription.houseId}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      #{subscription.landlordId}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {subscription.roomCount}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-foreground">
                      {formatMoney(subscription.monthlyAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        domain="subscription"
                        status={subscription.status}
                      />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {formatDate(subscription.nextDueDate)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDetailId(subscription.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium transition hover:bg-muted"
                      >
                        <Eye className="size-3.5" /> Xem
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Trang {pagination.page}/{pagination.totalPages} · {pagination.total}{" "}
            nhà
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 transition hover:bg-muted disabled:opacity-50"
            >
              <ChevronLeft className="size-4" /> Trước
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((value) => value + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 transition hover:bg-muted disabled:opacity-50"
            >
              Sau <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      ) : null}

      <SubscriptionDetailModal
        subscriptionId={detailId}
        onClose={() => setDetailId(null)}
      />
    </div>
  );
}

interface SubscriptionDetailModalProps {
  subscriptionId: number | null;
  onClose: () => void;
}

function SubscriptionDetailModal({
  subscriptionId,
  onClose,
}: SubscriptionDetailModalProps) {
  const query = useQuery({
    queryKey: ["admin-subscription-detail", subscriptionId],
    queryFn: () => subscriptionApi.getAdmin(subscriptionId as number),
    enabled: subscriptionId !== null,
  });

  const subscription = query.data ?? null;

  return (
    <Modal
      open={subscriptionId !== null}
      title="Chi tiết phí quản lý"
      onClose={onClose}
      className="sm:max-w-3xl"
    >
      {query.isPending ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Đang tải chi tiết…
        </div>
      ) : subscription === null ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Không tải được chi tiết phí quản lý.
        </p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="subscription" status={subscription.status} />
            <span className="text-sm text-muted-foreground">
              Nhà #{subscription.houseId} · Chủ trọ #{subscription.landlordId}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <InfoTile label="Số phòng" value={String(subscription.roomCount)} />
            <InfoTile
              label="Giá/phòng"
              value={formatMoney(subscription.pricePerRoom)}
            />
            <InfoTile
              label="Phí mỗi tháng"
              value={formatMoney(subscription.monthlyAmount)}
            />
            <InfoTile
              label="Đến hạn"
              value={formatDate(subscription.nextDueDate)}
            />
            <InfoTile
              label="Kỳ hiện tại"
              value={`${formatDate(subscription.currentPeriodStart)} - ${formatDate(
                subscription.currentPeriodEnd,
              )}`}
            />
            <InfoTile
              label="Cảnh báo trước"
              value={`${subscription.warnDaysBefore} ngày`}
            />
            <InfoTile
              label="Ân hạn"
              value={`${subscription.graceDays} ngày`}
            />
            <InfoTile
              label="Khoá lúc"
              value={
                subscription.lockedAt ? formatDate(subscription.lockedAt) : "—"
              }
            />
          </div>

          <div>
            <p className="mb-2 text-sm font-medium text-foreground">Hoá đơn</p>
            {subscription.invoices && subscription.invoices.length > 0 ? (
              <div className="overflow-hidden rounded-lg border border-border">
                <table className="w-full text-sm">
                  <thead className="border-b border-border bg-muted/60 text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Kỳ</th>
                      <th className="px-3 py-2 font-medium">Số phòng</th>
                      <th className="px-3 py-2 font-medium">Số tiền</th>
                      <th className="px-3 py-2 font-medium">VAT</th>
                      <th className="px-3 py-2 font-medium">Tổng</th>
                      <th className="px-3 py-2 font-medium">Trạng thái</th>
                      <th className="px-3 py-2 font-medium">Đến hạn</th>
                      <th className="px-3 py-2 text-right font-medium">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {subscription.invoices.map((invoice) => (
                      <tr key={invoice.id}>
                        <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                          {formatDate(invoice.periodStart)} -{" "}
                          {formatDate(invoice.periodEnd)}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">
                          {invoice.roomCount}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-foreground">
                          {formatMoney(invoice.amount)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                          {formatMoney(invoice.vatAmount)} ({invoice.vatPercent}%)
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap font-medium text-foreground">
                          {formatMoney(invoice.totalAmount)}
                        </td>
                        <td className="px-3 py-2">
                          <StatusBadge
                            domain="subscription_invoice"
                            status={invoice.status}
                          />
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                          {formatDate(invoice.dueDate)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <span className="text-xs text-muted-foreground">
                            {invoice.paidAt
                              ? formatDate(invoice.paidAt)
                              : invoice.status === "paid"
                                ? "Đã trả"
                                : "—"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
                Chưa có hoá đơn nào.
              </p>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}
