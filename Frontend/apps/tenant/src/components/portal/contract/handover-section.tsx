"use client";

import { Dialog } from "@base-ui/react/dialog";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  PenLine,
  X,
} from "lucide-react";
import { useState } from "react";
import type { ContractDetail, HandoverRecord } from "@repo/types";
import { Alert } from "@/components/feedback/alert";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { getActionErrorMessage } from "@/lib/errors";
import { formatDate } from "@/lib/format";
import { useSignHandover } from "./mutations";
import { SignedFileButton } from "./signed-file-button";

const TYPE_LABEL: Record<string, string> = {
  move_in: "Bàn giao vào",
  move_out: "Bàn giao ra",
};

const CONDITION_LABEL: Record<string, string> = {
  new: "Mới",
  good: "Tốt",
  used: "Đã qua sử dụng",
  needs_repair: "Cần sửa chữa",
  damaged: "Hư hỏng",
  broken: "Hỏng",
  missing: "Thiếu",
};

const typeLabel = (type: string): string => TYPE_LABEL[type] ?? "Bàn giao";

const conditionLabel = (status: string): string =>
  CONDITION_LABEL[status] ?? status;

const canSign = (contract: ContractDetail, handover: HandoverRecord): boolean =>
  handover.tenantSignedAt === null &&
  contract.status !== "draft" &&
  contract.status !== "liquidated";

function SignatureChip({ signed, label }: { signed: boolean; label: string }) {
  return (
    <span
      className={
        signed
          ? "inline-flex items-center gap-1 rounded-full bg-status-green-bg px-2 py-0.5 text-xs font-semibold text-status-green-fg"
          : "inline-flex items-center gap-1 rounded-full bg-status-yellow-bg px-2 py-0.5 text-xs font-semibold text-status-yellow-fg"
      }
    >
      {signed ? (
        <CheckCircle2 className="size-3.5" aria-hidden />
      ) : (
        <Clock className="size-3.5" aria-hidden />
      )}
      {label}
    </span>
  );
}

export function HandoversSection({ contract }: { contract: ContractDetail }) {
  const { toast } = useToast();
  const signHandover = useSignHandover(contract.id);
  const [signTarget, setSignTarget] = useState<HandoverRecord | null>(null);
  const [viewingId, setViewingId] = useState<number | null>(null);
  const [signError, setSignError] = useState<string | null>(null);

  const handovers = contract.handovers;
  const viewing =
    handovers.find((handover) => handover.id === viewingId) ?? null;

  const confirmSign = async () => {
    if (signTarget === null) {
      return;
    }

    setSignError(null);

    try {
      await signHandover.mutateAsync(signTarget.id);
      toast({
        title: "Đã ký biên bản bàn giao",
        description: "Biên bản đã được ghi nhận chữ ký của bạn.",
        variant: "success",
      });
      setSignError(null);
      setSignTarget(null);
    } catch (error) {
      const message = getActionErrorMessage(
        error,
        "Không thể ký biên bản bàn giao",
        "biên bản bàn giao",
      );
      setSignError(message);
      toast({
        title: "Không thể ký biên bản",
        description: message,
        variant: "error",
      });
    }
  };

  return (
    <section
      aria-labelledby="contract-handovers-title"
      className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-5">
        <h2 id="contract-handovers-title" className="text-h3 font-bold text-foreground">
          Biên bản bàn giao
        </h2>
      </div>

      <div className="px-4 py-4 sm:px-5">
        {signError !== null && (
          <Alert
            variant="destructive"
            title="Không thể ký biên bản"
            className="mb-3"
          >
            {signError}
          </Alert>
        )}

        {handovers.length === 0 ? (
          <p className="rounded-xl bg-surface-sunken/70 px-3.5 py-3 text-sm text-muted-foreground">
            Chưa có biên bản bàn giao.
          </p>
        ) : (
          <ul className="space-y-3">
            {handovers.map((handover) => {
              const signable = canSign(contract, handover);

              return (
                <li
                  key={handover.id}
                  className="rounded-xl border border-border bg-surface-raised p-3.5"
                >
                  <div className="flex items-start gap-3">
                    <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
                      <ClipboardList className="size-4" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-foreground">
                        {typeLabel(handover.type)}
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          {formatDate(handover.handoverAt)}
                        </span>
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <SignatureChip
                          signed={handover.landlordSignedAt !== null}
                          label={
                            handover.landlordSignedAt !== null
                              ? "Chủ nhà đã ký"
                              : "Chờ chủ nhà ký"
                          }
                        />
                        <SignatureChip
                          signed={handover.tenantSignedAt !== null}
                          label={
                            handover.tenantSignedAt !== null
                              ? "Bạn đã ký"
                              : "Chờ bạn ký"
                          }
                        />
                      </div>
                      {handover.note !== null && handover.note.trim() !== "" && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          {handover.note}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setViewingId(handover.id)}
                    >
                      Xem biên bản
                    </Button>
                    {signable && (
                      <Button
                        size="sm"
                        onClick={() => setSignTarget(handover)}
                      >
                        <PenLine className="size-4" aria-hidden />
                        Ký biên bản
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <ConfirmDialog
        open={signTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSignTarget(null);
          }
        }}
        title="Ký biên bản bàn giao?"
        description={
          signTarget === null
            ? undefined
            : `Bạn xác nhận ${typeLabel(signTarget.type).toLowerCase()} ngày ${formatDate(
                signTarget.handoverAt,
              )}. Sau khi ký, biên bản sẽ được lưu làm căn cứ pháp lý.`
        }
        confirmLabel="Ký xác nhận"
        cancelLabel="Để sau"
        loading={signHandover.isPending}
        onConfirm={() => {
          void confirmSign();
        }}
      />

      {viewing !== null && (
        <Dialog.Root
          open
          onOpenChange={(open) => {
            if (!open) {
              setViewingId(null);
            }
          }}
        >
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-dialog bg-surface-overlay backdrop-blur-sm" />
            <Dialog.Popup className="fixed inset-x-0 bottom-0 z-dialog max-h-[92dvh] overflow-y-auto rounded-t-2xl border border-border bg-surface-raised p-5 shadow-pop outline-none sm:inset-auto sm:left-1/2 sm:top-1/2 sm:max-h-[88dvh] sm:w-[34rem] sm:max-w-[calc(100vw-2rem)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6">
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <Dialog.Title className="text-h3 font-bold text-foreground">
                    {typeLabel(viewing.type)}
                  </Dialog.Title>
                  <Dialog.Description className="mt-1 text-sm text-muted-foreground">
                    {formatDate(viewing.handoverAt)} · {viewing.items.length} hạng
                    mục
                  </Dialog.Description>
                </div>
                <Dialog.Close
                  aria-label="Đóng"
                  className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-4" aria-hidden />
                </Dialog.Close>
              </div>

              {viewing.items.length === 0 ? (
                <Alert variant="info" title="Chưa có hạng mục">
                  Biên bản này chưa ghi nhận hạng mục nào.
                </Alert>
              ) : (
                <ul className="divide-y divide-border/60 rounded-xl border border-border">
                  {viewing.items.map((item) => (
                    <li key={item.id} className="px-3.5 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-foreground">
                          {item.itemName}
                        </p>
                        <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                          {conditionLabel(item.conditionStatus)}
                        </span>
                      </div>
                      {item.note !== null && item.note.trim() !== "" && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {item.note}
                        </p>
                      )}
                      {item.photoMediaId !== null && (
                        <div className="mt-2">
                          <SignedFileButton
                            mediaId={item.photoMediaId}
                            label="Xem ảnh hiện trạng"
                            kind="image"
                            variant="outline"
                            size="xs"
                          />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              {viewing.note !== null && viewing.note.trim() !== "" && (
                <div className="mt-4 rounded-xl bg-surface-sunken/70 p-3.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    Ghi chú
                  </p>
                  <p className="mt-1 whitespace-pre-line text-sm text-foreground">
                    {viewing.note}
                  </p>
                </div>
              )}
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      )}
    </section>
  );
}
