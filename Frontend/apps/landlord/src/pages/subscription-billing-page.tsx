import type { LandlordSubscription, SubscriptionInvoice } from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { formatDate, formatMoney } from "@repo/formatters";
import { StatusBadge } from "@repo/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Info, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { queryKeys } from "../lib/query-keys";
import { subscriptionApi } from "../lib/subscription-api";

const createIdempotencyKey = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

export function SubscriptionBillingPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [returnCode] = useState(() => searchParams.get("vnp_ResponseCode"));

  useEffect(() => {
    if (returnCode === null) return;

    void queryClient.invalidateQueries({
      queryKey: queryKeys.subscriptions(),
    });
    setSearchParams({}, { replace: true });
  }, [queryClient, returnCode, setSearchParams]);

  const query = useQuery({
    queryKey: queryKeys.subscriptions(),
    queryFn: () => subscriptionApi.listMine(),
  });

  const subscriptions = query.data ?? [];
  const lockedCount = subscriptions.filter(
    (item) => item.status === "locked",
  ).length;
  const warningCount = subscriptions.filter(
    (item) => item.status === "warning",
  ).length;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-foreground">Phí quản lý</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Phí quản lý tính theo số phòng đang hoạt động của mỗi nhà, thanh toán
          theo tháng.
        </p>
      </div>

      {returnCode !== null ? (
        <div
          className={
            returnCode === "00"
              ? "rounded-xl border border-status-green-fg/30 bg-status-green-bg px-4 py-3 text-sm text-status-green-fg"
              : "rounded-xl border border-status-red-fg/30 bg-status-red-bg px-4 py-3 text-sm text-status-red-fg"
          }
        >
          {returnCode === "00"
            ? "Đã gửi yêu cầu thanh toán. Hoá đơn sẽ được cập nhật khi cổng thanh toán xác nhận."
            : "Giao dịch chưa thành công hoặc đã bị huỷ."}
        </div>
      ) : null}

      {lockedCount > 0 ? (
        <div className="rounded-xl border border-status-red-fg/30 bg-status-red-bg px-4 py-3 text-sm text-status-red-fg">
          <p className="font-medium">
            {lockedCount} nhà đang bị tạm khoá thao tác do chưa thanh toán.
          </p>
          <p className="mt-1 opacity-90">
            Bạn vẫn có thể xem dữ liệu, thanh toán và đăng tin; các thao tác thay
            đổi phòng, hợp đồng, hoá đơn sẽ mở lại sau khi được xác nhận thanh
            toán.
          </p>
        </div>
      ) : null}

      {warningCount > 0 ? (
        <div className="rounded-xl border border-status-yellow-fg/30 bg-status-yellow-bg px-4 py-3 text-sm text-status-yellow-fg">
          <p className="font-medium">
            {warningCount} nhà sắp đến hạn thanh toán phí quản lý.
          </p>
          <p className="mt-1 opacity-90">
            Vui lòng thanh toán trước hạn để tránh bị tạm khoá thao tác.
          </p>
        </div>
      ) : null}

      {query.isPending ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Đang tải dữ liệu…
        </div>
      ) : query.isError ? (
        <div className="rounded-xl border border-border bg-card py-16 text-center text-sm text-destructive">
          Không tải được thông tin phí quản lý.
        </div>
      ) : subscriptions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card py-16 text-center">
          <Building2 className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-2 text-sm text-muted-foreground">
            Bạn chưa có nhà nào được tính phí quản lý.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {subscriptions.map((subscription) => (
            <SubscriptionCard
              key={subscription.id}
              subscription={subscription}
            />
          ))}
        </div>
      )}

      <div className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>
          Bạn có thể thanh toán trực tuyến qua VNPay. Hoá đơn được cập nhật tự
          động sau khi cổng thanh toán xác nhận; nếu đã chuyển khoản nhưng chưa
          thấy cập nhật, vui lòng liên hệ bộ phận hỗ trợ kèm chứng từ.
        </p>
      </div>
    </div>
  );
}

function SubscriptionCard({
  subscription,
}: {
  subscription: LandlordSubscription;
}) {
  const invoices = subscription.invoices ?? [];
  const unpaid = invoices.filter((invoice) => invoice.status !== "paid");

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-secondary text-secondary-foreground">
            <Building2 className="size-4.5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-foreground">
              Nhà #{subscription.houseId}
            </p>
            <p className="text-xs text-muted-foreground">
              {subscription.roomCount} phòng ·{" "}
              {formatMoney(subscription.pricePerRoom)}/phòng
            </p>
          </div>
        </div>
        <StatusBadge domain="subscription" status={subscription.status} />
      </div>

      <div className="grid grid-cols-2 gap-3 px-4 py-4 sm:grid-cols-4">
        <Stat
          label="Phí mỗi tháng"
          value={formatMoney(subscription.monthlyAmount)}
        />
        <Stat label="Đến hạn" value={formatDate(subscription.nextDueDate)} />
        <Stat
          label="Kỳ hiện tại"
          value={`${formatDate(subscription.currentPeriodStart)} - ${formatDate(
            subscription.currentPeriodEnd,
          )}`}
        />
        <Stat
          label="Hoá đơn chưa trả"
          value={String(unpaid.length)}
        />
      </div>

      {invoices.length > 0 ? (
        <details className="border-t border-border">
          <summary className="cursor-pointer px-4 py-2.5 text-sm font-medium text-foreground">
            Lịch sử hoá đơn ({invoices.length})
          </summary>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-y border-border bg-muted/60 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Kỳ</th>
                  <th className="px-4 py-2 font-medium">Số tiền</th>
                  <th className="px-4 py-2 font-medium">Trạng thái</th>
                  <th className="px-4 py-2 font-medium">Đến hạn</th>
                  <th className="px-4 py-2 font-medium">Đã trả</th>
                  <th className="px-4 py-2 text-right font-medium">Thanh toán</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {invoices.map((invoice) => (
                  <tr key={invoice.id}>
                    <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">
                      {formatDate(invoice.periodStart)} -{" "}
                      {formatDate(invoice.periodEnd)}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-foreground">
                      {formatMoney(invoice.amount)}
                    </td>
                    <td className="px-4 py-2">
                      <StatusBadge
                        domain="subscription_invoice"
                        status={invoice.status}
                      />
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">
                      {formatDate(invoice.dueDate)}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-muted-foreground">
                      {invoice.paidAt ? formatDate(invoice.paidAt) : "—"}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {invoice.status === "paid" ||
                      invoice.status === "canceled" ? null : (
                        <InvoicePayButton invoice={invoice} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      ) : null}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

function InvoicePayButton({ invoice }: { invoice: SubscriptionInvoice }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const pay = useMutation({
    mutationFn: () =>
      subscriptionApi.payInvoice(invoice.id, createIdempotencyKey()),
    onSuccess: (result) => {
      if (result.paymentUrl !== null) {
        window.location.assign(result.paymentUrl);
        return;
      }

      setError("Chưa thể tạo liên kết thanh toán. Vui lòng thử lại sau.");
      void queryClient.invalidateQueries({
        queryKey: queryKeys.subscriptions(),
      });
    },
    onError: (err) => setError(getApiErrorMessage(err)),
  });

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pay.isPending}
        onClick={() => {
          setError(null);
          pay.mutate();
        }}
        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground transition hover:bg-primary-hover disabled:opacity-60"
      >
        {pay.isPending ? <Loader2 className="size-3.5 animate-spin" /> : null}
        Thanh toán
      </button>
      {error ? (
        <span className="max-w-40 text-right text-xs text-destructive">
          {error}
        </span>
      ) : null}
    </div>
  );
}
