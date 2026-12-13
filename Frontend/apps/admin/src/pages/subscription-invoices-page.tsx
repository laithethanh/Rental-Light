import type { AdminSubscriptionInvoice } from "@repo/types";
import { formatDate, formatMoney } from "@repo/formatters";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useState } from "react";
import { StatusBadge } from "../components/status-badge";
import { cn } from "../lib/cn";
import { subscriptionApi } from "../lib/subscription-api";

const STATUS_TABS = [
  { value: "", label: "Tất cả" },
  { value: "pending", label: "Chưa thanh toán" },
  { value: "paid", label: "Đã thanh toán" },
  { value: "overdue", label: "Quá hạn" },
  { value: "canceled", label: "Đã huỷ" },
] as const;

export function SubscriptionInvoicesPage() {
  const [status, setStatus] = useState<string>("");
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ["admin-subscription-invoices", page, status],
    queryFn: () =>
      subscriptionApi.listAdminInvoices({
        page,
        limit: 20,
        status:
          status === ""
            ? undefined
            : (status as AdminSubscriptionInvoice["status"]),
      }),
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const changeStatus = (value: string) => {
    setStatus(value);
    setPage(1);
  };

  return (
    <div className="space-y-4">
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

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        {query.isPending ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Đang tải dữ liệu…
          </div>
        ) : query.isError ? (
          <div className="py-16 text-center text-sm text-destructive">
            Không tải được danh sách hoá đơn phí quản lý.
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Chưa có hoá đơn phí quản lý nào.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] text-sm">
              <thead className="border-b border-border bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Nhà</th>
                  <th className="px-4 py-2.5 font-medium">Chủ trọ</th>
                  <th className="px-4 py-2.5 font-medium">Kỳ</th>
                  <th className="px-4 py-2.5 font-medium">Số phòng</th>
                  <th className="px-4 py-2.5 font-medium">Tạm tính</th>
                  <th className="px-4 py-2.5 font-medium">VAT</th>
                  <th className="px-4 py-2.5 font-medium">Tổng</th>
                  <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                  <th className="px-4 py-2.5 font-medium">Đến hạn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((invoice) => (
                  <tr key={invoice.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">
                        {invoice.house.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        #{invoice.house.id}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-foreground">
                        {invoice.landlord.fullName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {invoice.landlord.phone ?? `#${invoice.landlord.id}`}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {formatDate(invoice.periodStart)} -{" "}
                      {formatDate(invoice.periodEnd)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {invoice.roomCount}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-foreground">
                      {formatMoney(invoice.amount)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {formatMoney(invoice.vatAmount)}
                      <span className="ml-1 text-xs">
                        ({invoice.vatPercent}%)
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-medium text-foreground">
                      {formatMoney(invoice.totalAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge
                        domain="subscription_invoice"
                        status={invoice.status}
                      />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {formatDate(invoice.dueDate)}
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
            hoá đơn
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
    </div>
  );
}
