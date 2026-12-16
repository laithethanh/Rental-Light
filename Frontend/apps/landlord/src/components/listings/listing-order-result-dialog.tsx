import type { ListingOrderResult } from "@repo/types";
import { Button, Modal, StatusBadge } from "@repo/ui";
import { RefreshCw } from "lucide-react";
import { formatVnd } from "../../lib/format";

export interface ListingOrderResultDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  result: ListingOrderResult | null;
  onRefresh?: () => void;
  refreshing?: boolean;
}

const ORDER_TYPE_LABEL: Record<ListingOrderResult["order"]["orderType"], string> = {
  new: "Đăng tin mới",
  renew: "Gia hạn tin",
  boost: "Đẩy tin",
};

export function ListingOrderResultDialog({
  open,
  onOpenChange,
  result,
  onRefresh,
  refreshing = false,
}: ListingOrderResultDialogProps) {
  const order = result?.order ?? null;

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Kết quả tạo đơn"
      description={
        order !== null
          ? `Mã đơn ${order.orderCode}`
          : "Không có thông tin đơn hàng."
      }
      size="md"
      footer={
        <>
          {onRefresh !== undefined ? (
            <Button
              type="button"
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
              Kiểm tra lại
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            Đóng
          </Button>
        </>
      }
    >
      {order === null ? (
        <p className="text-sm text-muted-foreground">
          Không có dữ liệu đơn hàng để hiển thị.
        </p>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 p-3">
            <div>
              <p className="text-sm font-semibold text-foreground">
                {ORDER_TYPE_LABEL[order.orderType]}
                {order.boostDays !== null ? ` · ${order.boostDays} ngày` : ""}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {order.tier === "vip" ? "Gói VIP" : "Gói thường"} ·{" "}
                {order.durationDays} ngày
              </p>
            </div>
            <StatusBadge domain="listing_order" status={order.status} />
          </div>

          <dl className="divide-y divide-border text-sm">
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-muted-foreground">Tạm tính</dt>
              <dd className="font-medium text-foreground">
                {formatVnd(order.amount)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="text-muted-foreground">
                VAT {order.vatPercent}%
              </dt>
              <dd className="font-medium text-foreground">
                {formatVnd(order.vatAmount)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3 py-2">
              <dt className="font-semibold text-foreground">Tổng cộng</dt>
              <dd className="text-base font-bold text-foreground">
                {formatVnd(order.totalAmount)}
              </dd>
            </div>
          </dl>

          {order.status === "pending" ? (
            <div className="rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/60 p-3 text-xs leading-relaxed text-status-yellow-fg">
              Đơn hàng đang chờ xác nhận thanh toán. Sau khi VNPay xác nhận, bấm
              &quot;Kiểm tra lại&quot; để cập nhật trạng thái tin đăng.
            </div>
          ) : order.status === "success" ? (
            <div className="rounded-xl border border-status-green-fg/25 bg-status-green-bg/60 p-3 text-xs leading-relaxed text-status-green-fg">
              Thanh toán đã được ghi nhận. Trạng thái tin đăng đã được cập nhật.
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs leading-relaxed text-muted-foreground">
              Đơn hàng chưa hoàn tất. Bạn có thể thử tạo đơn thanh toán mới từ
              trang tin đăng.
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
