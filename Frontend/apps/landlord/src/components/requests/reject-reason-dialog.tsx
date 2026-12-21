import { Button, Modal, Textarea } from "@repo/ui";
import { useEffect, useState } from "react";
import { getActionErrorMessage } from "../../lib/errors";

const MAX_REASON_LENGTH = 500;

export interface RejectReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantName: string;
  onReject: (reason: string) => Promise<void>;
}

export function RejectReasonDialog({
  open,
  onOpenChange,
  tenantName,
  onReject,
}: RejectReasonDialogProps) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setReason("");
      setError(undefined);
      setSubmitting(false);
    }
  }, [open]);

  const handleSubmit = async () => {
    const trimmed = reason.trim();
    if (trimmed.length === 0) {
      setError("Vui lòng nhập lý do từ chối.");
      return;
    }
    if (trimmed.length > MAX_REASON_LENGTH) {
      setError(`Lý do tối đa ${MAX_REASON_LENGTH} ký tự.`);
      return;
    }

    setSubmitting(true);
    setError(undefined);
    try {
      await onReject(trimmed);
      onOpenChange(false);
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể từ chối yêu cầu xem phòng",
          "yêu cầu xem phòng",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!submitting) onOpenChange(next);
      }}
      closeOnBackdrop={!submitting}
      size="md"
      title="Từ chối yêu cầu xem phòng"
      description={`Khách ${tenantName} sẽ nhận được lý do từ chối. Hãy viết ngắn gọn và lịch sự.`}
      footer={
        <>
          <Button
            variant="outline"
            size="md"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            variant="destructive"
            size="md"
            loading={submitting}
            onClick={() => void handleSubmit()}
          >
            Từ chối yêu cầu
          </Button>
        </>
      }
    >
      <Textarea
        label="Lý do từ chối"
        required
        value={reason}
        onChange={(event) => {
          setReason(event.target.value.slice(0, MAX_REASON_LENGTH));
          if (error !== undefined) setError(undefined);
        }}
        error={error}
        placeholder="Ví dụ: Phòng đã được thuê hoặc khung giờ hẹn không còn trống."
        maxLength={MAX_REASON_LENGTH}
        disabled={submitting}
        autoFocus
      />
      <p className="mt-1.5 text-right text-xs text-muted-foreground tabular-nums">
        {reason.length}/{MAX_REASON_LENGTH}
      </p>
    </Modal>
  );
}
