import { extractValidationIssues } from "@repo/api-client";
import { Button, Modal, Textarea, toast } from "@repo/ui";
import { TriangleAlert } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import {
  getHouseReviewErrorCode,
  getHouseReviewErrorMessage,
  shouldRefetchHouseOnError,
  useHideHouseMutation,
  useRejectHouseMutation,
} from "../../lib/house-review-mutations";

export type HouseReasonDialogKind = "reject" | "hide";

export interface HouseReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houseId: number;
  houseName: string;
  kind: HouseReasonDialogKind;
}

const MAX_REASON_LENGTH = 500;

export function HouseReasonDialog({
  open,
  onOpenChange,
  houseId,
  houseName,
  kind,
}: HouseReasonDialogProps) {
  const formId = useId();
  const rejectMutation = useRejectHouseMutation();
  const hideMutation = useHideHouseMutation();
  const mutation = kind === "reject" ? rejectMutation : hideMutation;
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const isReject = kind === "reject";
  const title = isReject ? "Từ chối nhà" : "Ẩn nhà khỏi trang công khai";
  const description = isReject
    ? `Nhập lý do từ chối nhà ${houseName}. Lý do sẽ được gửi tới chủ trọ.`
    : `Nhập lý do ẩn nhà ${houseName} (không bắt buộc). Lý do sẽ được gửi tới chủ trọ.`;
  const fieldLabel = isReject ? "Lý do từ chối" : "Lý do ẩn";
  const submitLabel = isReject ? "Từ chối nhà" : "Ẩn nhà";

  const resetForm = () => {
    setReason("");
    setError(undefined);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && mutation.isPending) return;
    if (!next) resetForm();
    onOpenChange(next);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) return;

    const trimmed = reason.trim();

    if (isReject && trimmed.length === 0) {
      setError("Vui lòng nhập lý do từ chối.");
      return;
    }

    if (trimmed.length > MAX_REASON_LENGTH) {
      setError(`Lý do không được vượt quá ${MAX_REASON_LENGTH} ký tự.`);
      return;
    }

    setError(undefined);

    try {
      if (isReject) {
        await rejectMutation.mutateAsync({
          houseId,
          rejectReason: trimmed,
        });
      } else {
        await hideMutation.mutateAsync({
          houseId,
          reason: trimmed === "" ? null : trimmed,
        });
      }

      toast.success(
        isReject
          ? `Đã từ chối nhà ${houseName}.`
          : `Đã ẩn nhà ${houseName} khỏi trang công khai.`,
      );
      resetForm();
      onOpenChange(false);
    } catch (errorValue) {
      const issues = extractValidationIssues(errorValue);
      const reasonIssue = issues.find(
        (issue) => issue.path === "reason" || issue.path === "rejectReason",
      );

      if (reasonIssue !== undefined) {
        setError(reasonIssue.message);
        return;
      }

      const code = getHouseReviewErrorCode(errorValue);

      if (code === "REASON_REQUIRED") {
        setError("Vui lòng nhập lý do từ chối.");
        return;
      }

      toast.error(getHouseReviewErrorMessage(errorValue));

      if (shouldRefetchHouseOnError(errorValue)) {
        resetForm();
        onOpenChange(false);
      }
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      closeOnBackdrop={!mutation.isPending}
      size="md"
      title={title}
      description={description}
      footer={
        <>
          <Button
            variant="outline"
            size="md"
            disabled={mutation.isPending}
            onClick={() => handleOpenChange(false)}
          >
            Huỷ
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="destructive"
            size="md"
            loading={mutation.isPending}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-4"
        noValidate
      >
        <div
          role="note"
          className="flex items-start gap-2 rounded-lg bg-status-yellow-bg px-3 py-2 text-xs leading-relaxed text-status-yellow-fg"
        >
          <TriangleAlert
            className="mt-0.5 size-3.5 shrink-0"
            strokeWidth={1.9}
            aria-hidden
          />
          <span>
            {isReject
              ? "Nhà sẽ bị từ chối. Chủ trọ cần chỉnh sửa và gửi duyệt lại nếu muốn hiển thị công khai."
              : "Nhà sẽ biến mất khỏi trang công khai cho đến khi được bỏ ẩn."}
          </span>
        </div>

        <Textarea
          label={fieldLabel}
          required={isReject}
          optional={!isReject}
          rows={5}
          maxLength={MAX_REASON_LENGTH}
          autoFocus
          value={reason}
          error={error}
          action={
            <span
              className={
                reason.length >= MAX_REASON_LENGTH
                  ? "text-xs font-medium text-destructive tabular-nums"
                  : "text-xs text-muted-foreground tabular-nums"
              }
            >
              {reason.length}/{MAX_REASON_LENGTH}
            </span>
          }
          placeholder={
            isReject
              ? "Nhập lý do từ chối nhà…"
              : "Nhập lý do ẩn nhà (không bắt buộc)…"
          }
          onChange={(event) => {
            setReason(event.target.value);
            if (error !== undefined) setError(undefined);
          }}
        />
      </form>
    </Modal>
  );
}
