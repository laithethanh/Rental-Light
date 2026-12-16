import type { SubscriptionPayment } from "@repo/types";
import { formatMoney } from "@repo/formatters";
import { Button, StatusBadge } from "@repo/ui";
import { Info, Loader2, RefreshCw } from "lucide-react";
import { cn } from "../../lib/cn";

export type PaymentRedirectNoticeProps =
  | {
      variant: "redirecting";
      className?: string;
    }
  | {
      variant: "result";
      payment: SubscriptionPayment;
      className?: string;
    }
  | {
      variant: "pending";
      onRecheck: () => void;
      checking?: boolean;
      className?: string;
    };

export function PaymentRedirectNotice(props: PaymentRedirectNoticeProps) {
  if (props.variant === "redirecting") {
    return (
      <div
        role="status"
        className={cn(
          "flex items-center gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2.5 text-xs font-medium text-foreground",
          props.className,
        )}
      >
        <Loader2
          className="size-4 shrink-0 animate-spin text-primary"
          strokeWidth={1.9}
          aria-hidden
        />
        <span>Đang chuyển tới cổng thanh toán VNPay…</span>
      </div>
    );
  }

  if (props.variant === "result") {
    const { payment } = props;
    return (
      <div
        role="status"
        className={cn(
          "rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-xs",
          props.className,
        )}
      >
        <p className="font-semibold text-foreground">Thông tin giao dịch</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] text-muted-foreground">
            {payment.paymentCode}
          </span>
          <StatusBadge domain="payment" status={payment.status} />
          <span className="money text-foreground">
            {formatMoney(payment.amount)}
          </span>
        </div>
        <p className="mt-1.5 text-muted-foreground">
          Trạng thái hóa đơn đã được làm mới. Nếu chưa thấy thay đổi, vui lòng
          thử lại sau ít phút.
        </p>
      </div>
    );
  }

  return (
    <div
      role="status"
      className={cn(
        "flex flex-col gap-2.5 rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/40 px-3 py-2.5 text-xs text-status-yellow-fg sm:flex-row sm:items-center sm:justify-between",
        props.className,
      )}
    >
      <div className="flex items-start gap-2">
        <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
        <p className="leading-relaxed">
          Nếu bạn đã hoàn tất thanh toán, trạng thái có thể mất ít phút để cập
          nhật.
        </p>
      </div>
      <Button
        variant="outline"
        size="sm"
        loading={props.checking ?? false}
        onClick={props.onRecheck}
        className="shrink-0 border-status-yellow-fg/30 bg-card/70 text-status-yellow-fg hover:bg-card"
        leftIcon={
          props.checking === true ? undefined : (
            <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
          )
        }
      >
        Kiểm tra lại
      </Button>
    </div>
  );
}
