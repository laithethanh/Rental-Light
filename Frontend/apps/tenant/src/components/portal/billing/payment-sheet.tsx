"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import type {
  BankTransferInstruction,
  Payment,
  PaymentCollectionMode,
  PaymentMethod,
} from "@repo/types";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { PaymentForm, type PaymentAllocationInput } from "./payment-form";
import { useBillDetail, useHousePaymentConfig } from "./queries";

interface PaymentSheetProps {
  title: string;
  description?: string;
  amountDue: string;
  transferContent: string;
  houseSlug: string | null;
  billId?: number;
  depositId?: number;
  allocations?: PaymentAllocationInput[];
  methods?: PaymentMethod[];
  collectionMode?: PaymentCollectionMode;
  lockAmount?: boolean;
  instruction?: BankTransferInstruction | null;
  instructionBillId?: number;
  onClose: () => void;
  onSubmitted: (payment: Payment) => void;
}

export function PaymentSheet({
  title,
  description,
  amountDue,
  transferContent,
  houseSlug,
  billId,
  depositId,
  allocations,
  methods,
  collectionMode,
  lockAmount = false,
  instruction,
  instructionBillId,
  onClose,
  onSubmitted,
}: PaymentSheetProps) {
  const config = useHousePaymentConfig(houseSlug);
  const shouldFetchInstruction =
    instruction === undefined && instructionBillId !== undefined;
  const instructionQuery = useBillDetail(
    shouldFetchInstruction ? (instructionBillId ?? null) : null,
  );
  const resolvedInstruction =
    instruction !== undefined
      ? instruction
      : (instructionQuery.data?.paymentInstruction ?? null);
  const loading =
    config.isPending || (shouldFetchInstruction && instructionQuery.isPending);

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
                {title}
              </Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                {description ??
                  "Chuyển khoản đúng số tiền và tải ảnh chứng từ để chủ trọ xác nhận."}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Đóng"
              className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>

          {loading ? (
            <div className="space-y-3" aria-hidden>
              <SkeletonCard variant="row" />
              <SkeletonCard variant="row" />
            </div>
          ) : (
            <PaymentForm
              amountDue={amountDue}
              transferContent={transferContent}
              billId={billId}
              depositId={depositId}
              allocations={allocations}
              allowDirect={config.data?.house.allowDirectPayment ?? true}
              methods={methods}
              collectionMode={collectionMode}
              instruction={resolvedInstruction}
              lockAmount={lockAmount}
              idPrefix="payment-sheet"
              onSubmitted={onSubmitted}
            />
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
