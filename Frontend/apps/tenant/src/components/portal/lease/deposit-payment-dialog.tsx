"use client";

import { Dialog } from "@base-ui/react/dialog";
import { AlertTriangle, Loader2, RefreshCw, Send, X } from "lucide-react";
import { useState } from "react";
import type { DepositDetail } from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { Alert } from "@/components/feedback/alert";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { uploadApi } from "@/lib/api-domains";
import { formatDateTime, formatMoney, isPastMoment } from "@/lib/format";
import { BankTransferInfo } from "./bank-transfer-info";
import { DepositCountdown } from "./countdown";
import {
  useCancelPayment,
  useCreateDepositPayment,
} from "./mutations";
import { useDepositDetail } from "./queries";
import { ProofUploadField } from "./proof-upload-field";

const createIdempotencyKey = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const isActivePaymentStatus = (status: string): boolean =>
  status === "awaiting_confirmation" || status === "pending";

interface DepositPaymentDialogProps {
  depositId: number;
  onClose: () => void;
  onSubmitted: () => void;
}

export function DepositPaymentDialog({
  depositId,
  onClose,
  onSubmitted,
}: DepositPaymentDialogProps) {
  const query = useDepositDetail(depositId);
  const deposit = query.data;

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm" />
        <Dialog.Popup className="fixed inset-x-0 bottom-0 z-dialog max-h-[92dvh] overflow-y-auto rounded-t-2xl border border-border bg-surface-raised p-5 shadow-pop outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[88dvh] sm:w-[32rem] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-h3 font-bold text-foreground">
                Thanh toán tiền cọc
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                Chuyển khoản và tải ảnh chứng từ để chủ trọ xác nhận.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>

          {query.isPending ? (
            <div className="space-y-3" aria-hidden>
              <SkeletonCard variant="row" />
              <SkeletonCard variant="row" />
            </div>
          ) : query.isError || deposit === undefined ? (
            <Alert variant="destructive" title="Không tải được khoản cọc">
              <p>{getApiErrorMessage(query.error)}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => {
                  void query.refetch();
                }}
              >
                <RefreshCw className="size-3.5" aria-hidden />
                Thử lại
              </Button>
            </Alert>
          ) : (
            <DepositPaymentContent
              deposit={deposit}
              onClose={onClose}
              onSubmitted={onSubmitted}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function DepositPaymentContent({
  deposit,
  onClose,
  onSubmitted,
}: {
  deposit: DepositDetail;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const { toast } = useToast();
  const createPayment = useCreateDepositPayment();
  const cancelPayment = useCancelPayment();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey] = useState(createIdempotencyKey);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const instruction = deposit.paymentInstruction;
  const activePayment =
    deposit.payments.find((payment) => isActivePaymentStatus(payment.status)) ??
    null;
  const isPending = deposit.status === "pending";
  const isExpired = isPastMoment(deposit.expiredAt);

  const handleSubmit = async () => {
    if (instruction === null) {
      return;
    }

    if (file === null) {
      setError("Vui lòng tải ảnh chứng từ chuyển khoản.");
      return;
    }

    setError(undefined);
    setSubmitting(true);

    try {
      const uploaded = await uploadApi.upload("payment_proof", file);

      await createPayment.mutateAsync({
        idempotencyKey,
        input: {
          depositId: deposit.id,
          collectionMode: "direct",
          method: "bank_transfer",
          amount: instruction.amount,
          proofImageMediaId: uploaded.mediaId,
          transferContent: instruction.transferContent,
        },
      });

      toast({
        title: "Đã gửi xác nhận thanh toán",
        description:
          "Chủ trọ sẽ kiểm tra chứng từ và xác nhận khoản cọc trong thời gian sớm nhất.",
        variant: "success",
      });
      onSubmitted();
      onClose();
    } catch (submitError) {
      setError(getApiErrorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelPayment = async () => {
    if (activePayment === null) {
      return;
    }

    try {
      await cancelPayment.mutateAsync(activePayment.id);
      toast({
        title: "Đã huỷ báo thanh toán",
        description: "Bạn có thể gửi lại xác nhận với chứng từ khác.",
        variant: "success",
      });
      setConfirmCancel(false);
    } catch (cancelError) {
      toast({
        title: "Không thể huỷ báo thanh toán",
        description: getApiErrorMessage(cancelError),
        variant: "error",
      });
    }
  };

  if (!isPending) {
    return (
      <Alert variant="info" title="Khoản cọc không chờ thanh toán">
        Khoản cọc này hiện không ở trạng thái chờ thanh toán nên không thể gửi
        xác nhận mới.
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-sunken px-3.5 py-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            Số tiền cần chuyển
          </p>
          <p className="text-xl font-extrabold tracking-tight text-foreground">
            {formatMoney(deposit.amount)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-medium text-muted-foreground">Còn lại</p>
          <p className="text-sm font-semibold text-status-yellow-fg">
            <DepositCountdown expiredAt={deposit.expiredAt} />
          </p>
        </div>
      </div>

      {activePayment !== null ? (
        <div className="space-y-3">
          <Alert variant="info" title="Đang chờ chủ trọ xác nhận">
            Bạn đã báo thanh toán {formatMoney(activePayment.amount)} lúc{" "}
            {formatDateTime(activePayment.createdAt)}. Vui lòng chờ chủ trọ kiểm
            tra và xác nhận.
          </Alert>

          {confirmCancel ? (
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="destructive"
                className="h-10 flex-1"
                disabled={cancelPayment.isPending}
                onClick={() => {
                  void handleCancelPayment();
                }}
              >
                {cancelPayment.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                ) : null}
                Xác nhận huỷ báo thanh toán
              </Button>
              <Button
                variant="outline"
                className="h-10 flex-1"
                disabled={cancelPayment.isPending}
                onClick={() => setConfirmCancel(false)}
              >
                Giữ lại
              </Button>
            </div>
          ) : (
            <Button
              variant="ghost"
              className="h-10 w-full"
              onClick={() => setConfirmCancel(true)}
            >
              Huỷ báo thanh toán để gửi lại
            </Button>
          )}
        </div>
      ) : isExpired ? (
        <Alert variant="warning" title="Đã quá hạn giữ phòng">
          Thời hạn giữ phòng đã kết thúc nên bạn không thể thanh toán khoản cọc
          này. Vui lòng đặt cọc lại nếu phòng vẫn còn trống.
        </Alert>
      ) : instruction === null ? (
        <Alert variant="warning" title="Chưa có thông tin nhận tiền">
          Chủ trọ chưa cấu hình tài khoản nhận cọc. Vui lòng liên hệ chủ trọ để
          được hướng dẫn thanh toán.
        </Alert>
      ) : (
        <>
          <BankTransferInfo instruction={instruction} />

          <div>
            <ProofUploadField
              id="deposit-payment-proof"
              file={file}
              onChange={(nextFile) => {
                setFile(nextFile);
                if (nextFile !== null) {
                  setError(undefined);
                }
              }}
              disabled={submitting}
            />
          </div>

          {error !== undefined && (
            <Alert variant="destructive" title="Chưa thể gửi xác nhận">
              {error}
            </Alert>
          )}

          <div className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
            <AlertTriangle className="size-4 shrink-0 text-status-yellow-fg" aria-hidden />
            Chỉ gửi sau khi bạn đã chuyển khoản đúng số tiền và nội dung.
          </div>

          <Button
            className="h-11 w-full"
            disabled={submitting || file === null}
            onClick={() => {
              void handleSubmit();
            }}
          >
            {submitting ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : (
              <Send className="size-4" aria-hidden />
            )}
            {submitting ? "Đang gửi…" : "Tôi đã chuyển khoản"}
          </Button>
        </>
      )}
    </div>
  );
}
