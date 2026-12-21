import type { MoveOutRequest, MoveOutRequestStatus } from "@repo/types";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Modal,
  StatusBadge,
  Textarea,
} from "@repo/ui";
import { CalendarClock, Check, DoorOpen, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useMoveOutActions, useContractMoveOuts } from "../../hooks/use-move-outs";
import { getActionErrorMessage, getErrorMessage } from "../../lib/errors";
import {
  displayOrDash,
  formatDateValue,
  formatDateTimeValue,
} from "../../lib/format";

export interface MoveOutRequestListProps {
  contractId: number;
  houseId: number;
  canHandle: boolean;
  handoversHref?: string;
  settlementHref: string;
  statusFilter?: MoveOutRequestStatus | "all";
}

export function MoveOutRequestList({
  contractId,
  houseId,
  canHandle,
  handoversHref,
  settlementHref,
  statusFilter = "all",
}: MoveOutRequestListProps) {
  const query = useContractMoveOuts(contractId);
  const actions = useMoveOutActions(houseId);
  const navigate = useNavigate();
  const [approveTarget, setApproveTarget] = useState<MoveOutRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<MoveOutRequest | null>(null);

  if (query.isLoading) {
    return (
      <p className="text-sm text-muted-foreground">Đang tải yêu cầu trả phòng...</p>
    );
  }

  if (query.isError) {
    return (
      <div className="rounded-xl border border-destructive/25 bg-destructive/[0.04] p-3 text-sm text-destructive">
        {getErrorMessage(
          query.error,
          "Không tải được yêu cầu trả phòng. Vui lòng kiểm tra kết nối và thử lại.",
        )}{" "}
        <button
          type="button"
          className="font-medium underline"
          onClick={() => void query.refetch()}
        >
          Thử lại
        </button>
      </div>
    );
  }

  const requests = (query.data ?? []).filter(
    (request) =>
      statusFilter === "all" || request.status === statusFilter,
  );

  return (
    <div className="space-y-3">
      {requests.length === 0 ? (
        <EmptyState
          icon={<DoorOpen className="size-5" strokeWidth={1.8} />}
          title={
            statusFilter === "all"
              ? "Chưa có yêu cầu trả phòng"
              : "Không có yêu cầu phù hợp"
          }
          description={
            statusFilter === "all"
              ? "Người thuê gửi yêu cầu trả phòng sẽ hiển thị tại đây."
              : "Thử chọn trạng thái khác để xem yêu cầu trả phòng."
          }
        />
      ) : (
        <ul className="space-y-2.5">
          {requests.map((request) => {
            const canAct =
              canHandle && request.status === "pending";
            return (
              <li
                key={request.id}
                className="rounded-xl border border-border bg-card p-3.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                        <CalendarClock className="size-4" aria-hidden />
                        Dự kiến trả phòng: {formatDateValue(request.expectedMoveOutDate)}
                      </span>
                      <StatusBadge domain="move_out" status={request.status} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Gửi lúc {formatDateTimeValue(request.createdAt)}
                    </p>
                  </div>
                  {canAct ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<X />}
                        disabled={actions.reject.isPending}
                        onClick={() => setRejectTarget(request)}
                      >
                        Từ chối
                      </Button>
                      <Button
                        size="sm"
                        leftIcon={<Check />}
                        onClick={() => setApproveTarget(request)}
                      >
                        Duyệt
                      </Button>
                    </div>
                  ) : null}
                </div>

                {request.reason !== null && request.reason.trim() !== "" ? (
                  <p className="mt-2 rounded-lg bg-muted/50 px-3 py-2 text-sm text-muted-foreground">
                    Lý do: {request.reason}
                  </p>
                ) : null}
                {request.rejectReason !== null ? (
                  <p className="mt-2 rounded-lg bg-status-red-bg/60 px-3 py-2 text-xs text-status-red-fg">
                    Lý do từ chối: {displayOrDash(request.rejectReason)}
                  </p>
                ) : null}

                {request.status === "approved" ? (
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-status-yellow-fg/25 bg-status-yellow-bg/40 px-3 py-2">
                    <p className="text-xs text-muted-foreground">
                      Đã duyệt trả phòng. Tiếp tục lập biên bản bàn giao ra và
                      quyết toán để chốt cọc, công nợ và thanh lý hợp đồng.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {handoversHref !== undefined ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate(handoversHref)}
                        >
                          Bàn giao trả phòng
                        </Button>
                      ) : null}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(settlementHref)}
                      >
                        Lập quyết toán
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={approveTarget !== null}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null);
        }}
        title="Duyệt yêu cầu trả phòng?"
        description="Duyệt yêu cầu không tự chấm dứt hợp đồng. Hợp đồng vẫn cần được quyết toán và thanh lý."
        confirmLabel="Duyệt trả phòng"
        loading={actions.approve.isPending}
        onConfirm={async () => {
          if (approveTarget === null) return;
          try {
            await actions.approve.mutateAsync({
              requestId: approveTarget.id,
              contractId,
            });
            setApproveTarget(null);
            navigate(settlementHref);
          } catch {
            return;
          }
        }}
      />

      {rejectTarget !== null ? (
        <RejectMoveOutModal
          request={rejectTarget}
          loading={actions.reject.isPending}
          onClose={() => setRejectTarget(null)}
          onReject={async (reason) => {
            await actions.reject.mutateAsync({
              requestId: rejectTarget.id,
              contractId,
              rejectReason: reason,
            });
            setRejectTarget(null);
          }}
        />
      ) : null}
    </div>
  );
}

function RejectMoveOutModal({
  request,
  loading,
  onClose,
  onReject,
}: {
  request: MoveOutRequest;
  loading: boolean;
  onClose: () => void;
  onReject: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setReason("");
    setError(null);
  }, [request.id]);

  const submit = async () => {
    const trimmed = reason.trim();
    if (trimmed === "") {
      setError("Vui lòng nhập lý do từ chối.");
      return;
    }
    try {
      await onReject(trimmed);
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể từ chối yêu cầu trả phòng",
          "yêu cầu trả phòng hoặc hợp đồng",
        ),
      );
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open && !loading) onClose();
      }}
      title="Từ chối yêu cầu trả phòng"
      description={`Ngày dự kiến trả phòng: ${formatDateValue(request.expectedMoveOutDate)}`}
      footer={
        <>
          <Button variant="outline" disabled={loading} onClick={onClose}>
            Hủy
          </Button>
          <Button
            variant="destructive"
            loading={loading}
            onClick={() => void submit()}
          >
            Từ chối
          </Button>
        </>
      }
    >
      <Textarea
        label="Lý do từ chối"
        required
        value={reason}
        onChange={(event) => {
          setReason(event.target.value);
          if (error !== null) setError(null);
        }}
        maxLength={500}
        placeholder="Ví dụ: Ngày trả phòng chưa đúng thời hạn báo trước."
        error={error ?? undefined}
        disabled={loading}
      />
    </Modal>
  );
}
