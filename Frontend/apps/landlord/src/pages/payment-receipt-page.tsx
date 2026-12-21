import { Button, EmptyState } from "@repo/ui";
import { ArrowLeft, Printer, ReceiptText, ShieldAlert } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { ReceiptView } from "../components/payments/receipt-view";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { usePaymentReceipt } from "../hooks/use-payments";
import { usePermissions } from "@repo/ui/vite";
import { PERMISSION_CODES } from "@repo/types";

export function PaymentReceiptPage() {
  const params = useParams();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const paymentId = Number(params.paymentId);
  const validPaymentId = Number.isInteger(paymentId) && paymentId > 0;

  const receiptQuery = usePaymentReceipt(
    validPaymentId ? paymentId : null,
    validPaymentId,
  );

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.PAYMENT_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Biên nhận" />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền xem biên nhận thanh toán."
        />
      </div>
    );
  }

  if (!validPaymentId) {
    return (
      <div className="space-y-5">
        <PageHeader title="Biên nhận" />
        <EmptyState
          icon={<ReceiptText className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không tìm thấy biên nhận"
          description="Đường dẫn không hợp lệ."
        />
      </div>
    );
  }

  if (receiptQuery.isLoading) {
    return <PageSkeleton />;
  }

  if (receiptQuery.isError || receiptQuery.data === undefined) {
    return (
      <div className="space-y-5 print:hidden">
        <PageHeader
          title="Biên nhận"
          actions={
            <Button
              variant="outline"
              leftIcon={<ArrowLeft />}
              onClick={() => navigate(-1)}
            >
              Quay lại
            </Button>
          }
        />
        <ErrorBlock
          error={receiptQuery.error}
          title="Không tải được biên nhận thanh toán"
          onRetry={() => void receiptQuery.refetch()}
          retrying={receiptQuery.isFetching}
        />
      </div>
    );
  }

  const receipt = receiptQuery.data;

  return (
    <div className="space-y-4">
      <div className="print:hidden">
        <PageHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              Biên nhận thanh toán
              <span className="text-sm font-normal text-muted-foreground">
                {receipt.paymentCode}
              </span>
            </span>
          }
          description="Biên nhận xác nhận giao dịch đã được thanh toán và ghi nhận trên hệ thống."
          actions={
            <>
              <Button
                variant="outline"
                leftIcon={<ArrowLeft />}
                onClick={() => navigate(-1)}
              >
                Quay lại
              </Button>
              <Button
                leftIcon={<Printer />}
                onClick={() => window.print()}
              >
                In biên nhận
              </Button>
            </>
          }
        />
      </div>

      <ReceiptView receipt={receipt} />
    </div>
  );
}
