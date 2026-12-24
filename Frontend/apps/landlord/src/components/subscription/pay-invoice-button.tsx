import type { SubscriptionInvoice, SubscriptionPaymentResult } from "@repo/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, type ButtonSize, type ButtonVariant } from "@repo/ui";
import { CreditCard } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "../../lib/cn";
import { getErrorMessage } from "../../lib/errors";
import { createIdempotencyKey } from "../../lib/idempotency";
import { invalidateSubscriptionQueries } from "../../lib/subscription";
import { subscriptionApi } from "../../lib/subscription-api";
import { PaymentRedirectNotice } from "./payment-redirect-notice";

export interface PayInvoiceButtonProps {
  invoice: SubscriptionInvoice;
  houseId: number;
  size?: ButtonSize;
  variant?: ButtonVariant;
  fullWidth?: boolean;
  className?: string;
}

export function PayInvoiceButton({
  invoice,
  houseId,
  size = "sm",
  variant = "primary",
  fullWidth = false,
  className,
}: PayInvoiceButtonProps) {
  const queryClient = useQueryClient();
  const idempotencyKeyRef = useRef<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [result, setResult] = useState<SubscriptionPaymentResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (idempotencyKeyRef.current === null) {
    idempotencyKeyRef.current = createIdempotencyKey();
  }

  const pay = useMutation({
    mutationFn: () =>
      subscriptionApi.payInvoice(invoice.id, idempotencyKeyRef.current as string),
    onSuccess: (paymentResult) => {
      setError(null);
      invalidateSubscriptionQueries(queryClient, houseId);

      const paymentUrl = paymentResult.paymentUrl;
      if (paymentUrl !== null && paymentUrl.trim() !== "") {
        setResult(null);
        setRedirecting(true);

        const navigateAway = () => {
          window.location.assign(paymentUrl);
        };

        if (typeof window.requestAnimationFrame === "function") {
          window.requestAnimationFrame(() => {
            window.requestAnimationFrame(navigateAway);
          });
        } else {
          window.setTimeout(navigateAway, 300);
        }
        return;
      }

      setRedirecting(false);
      setResult(paymentResult);
    },
    onError: (err) => {
      setRedirecting(false);
      const message = getErrorMessage(
        err,
        "Không thể tạo giao dịch thanh toán. Vui lòng thử lại.",
        "Không thể tạo giao dịch thanh toán vì hóa đơn hoặc gói dịch vụ vừa thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
      );
      invalidateSubscriptionQueries(queryClient, houseId);
      setError(message);
    },
  });

  const busy = pay.isPending || redirecting;

  const handlePay = () => {
    if (busy) return;
    setError(null);
    idempotencyKeyRef.current = createIdempotencyKey();
    pay.mutate();
  };

  return (
    <div className={cn("space-y-2", fullWidth && "w-full", className)}>
      <Button
        size={size}
        variant={variant}
        fullWidth={fullWidth}
        loading={pay.isPending || redirecting}
        disabled={busy}
        onClick={handlePay}
        leftIcon={
          busy ? undefined : (
            <CreditCard className="size-4" strokeWidth={1.9} aria-hidden />
          )
        }
      >
        {pay.isPending
          ? "Đang tạo giao dịch..."
          : redirecting
            ? "Đang chuyển tới VNPay..."
            : "Thanh toán"}
      </Button>

      {error !== null ? (
        <p
          role="alert"
          className="text-xs leading-relaxed text-destructive"
        >
          {error}
        </p>
      ) : null}

      {redirecting ? (
        <PaymentRedirectNotice variant="redirecting" />
      ) : result !== null ? (
        <PaymentRedirectNotice variant="result" payment={result.payment} />
      ) : null}
    </div>
  );
}
