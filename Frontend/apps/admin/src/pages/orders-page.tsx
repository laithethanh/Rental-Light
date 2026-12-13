import type { AdminListingOrder } from "@repo/api-client";
import { formatDate, formatMoney } from "@repo/formatters";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { useState } from "react";
import { StatusBadge } from "../components/status-badge";
import { cn } from "../lib/cn";
import { listingApi } from "../lib/listing-api";

const STATUS_TABS = [
  { value: "", label: "Tất cả" },
  { value: "pending", label: "Chờ thanh toán" },
  { value: "success", label: "Thành công" },
  { value: "failed", label: "Thất bại" },
  { value: "canceled", label: "Đã huỷ" },
] as const;

const ORDER_TYPE_LABELS: Record<string, string> = {
  new: "Đăng mới",
  renew: "Gia hạn",
  boost: "Đẩy tin",
};

export function OrdersPage() {
  const [status, setStatus] = useState<string>("");
  const [page, setPage] = useState(1);

  const query = useQuery({
    queryKey: ["admin-orders", page, status],
    queryFn: () =>
      listingApi.listAdminOrders({
        page,
        limit: 20,
        status:
          status === "" ? undefined : (status as AdminListingOrder["status"]),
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
            Không tải được danh sách đơn đăng tin.
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Chưa có đơn đăng tin nào.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead className="border-b border-border bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Mã đơn</th>
                  <th className="px-4 py-2.5 font-medium">Tin đăng</th>
                  <th className="px-4 py-2.5 font-medium">Gói</th>
                  <th className="px-4 py-2.5 font-medium">Loại</th>
                  <th className="px-4 py-2.5 font-medium">Tổng tiền</th>
                  <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                  <th className="px-4 py-2.5 font-medium">Tạo lúc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((order) => (
                  <tr key={order.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3 font-mono text-xs text-foreground">
                      {order.orderCode}
                    </td>
                    <td className="px-4 py-3">
                      {order.listing ? (
                        <div>
                          <p className="font-medium text-foreground">
                            {order.listing.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            #{order.listingId}
                          </p>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">
                          #{order.listingId}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {order.package?.name ?? `#${order.packageId}`}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {ORDER_TYPE_LABELS[order.orderType] ?? order.orderType}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-foreground">
                      {formatMoney(order.totalAmount)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge domain="listing_order" status={order.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {formatDate(order.createdAt)}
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
            đơn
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
