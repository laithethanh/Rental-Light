import { extractValidationIssues } from "@repo/api-client";
import { Button, Modal, Textarea, toast } from "@repo/ui";
import { TriangleAlert } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import {
  getListingModerationErrorCode,
  getListingModerationErrorMessage,
  shouldRefetchListingOnError,
  useHideListingMutation,
  useRejectListingMutation,
} from "../../lib/listing-moderation-mutations";

export type ListingReasonDialogKind = "reject" | "hide";

export interface ListingReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listingId: number;
  listingTitle: string;
  kind: ListingReasonDialogKind;
}

const MAX_REASON_LENGTH = 500;
const MIN_REJECT_REASON_LENGTH = 3;

export function ListingReasonDialog({
  open,
  onOpenChange,
  listingId,
  listingTitle,
  kind,
}: ListingReasonDialogProps) {
  const formId = useId();
  const rejectMutation = useRejectListingMutation();
  const hideMutation = useHideListingMutation();
  const mutation = kind === "reject" ? rejectMutation : hideMutation;
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const isReject = kind === "reject";
  const title = isReject ? "Từ chối tin đăng" : "Ẩn tin đăng khỏi trang công khai";
  const description = isReject
    ? `Nhập lý do từ chối tin đăng "${listingTitle}". Lý do sẽ được gửi tới chủ tin.`
    : `Nhập lý do ẩn tin đăng "${listingTitle}" (không bắt buộc). Lý do sẽ được gửi tới chủ tin.`;
  const fieldLabel = isReject ? "Lý do từ chối" : "Lý do ẩn";
  const submitLabel = isReject ? "Từ chối tin" : "Ẩn tin";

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

    if (isReject && trimmed.length < MIN_REJECT_REASON_LENGTH) {
      setError(
        `Lý do từ chối phải có ít nhất ${MIN_REJECT_REASON_LENGTH} ký tự.`,
      );
      return;
    }

    if (trimmed.length > MAX_REASON_LENGTH) {
      setError(`Lý do không được vượt quá ${MAX_REASON_LENGTH} ký tự.`);
      return;
    }

    setError(undefined);

    try {
      if (isReject) {
        await rejectMutation.mutateAsync({ listingId, reason: trimmed });
      } else {
        await hideMutation.mutateAsync({
          listingId,
          reason: trimmed === "" ? undefined : trimmed,
        });
      }

      toast.success(
        isReject
          ? `Đã từ chối tin đăng "${listingTitle}".`
          : `Đã ẩn tin đăng "${listingTitle}" khỏi trang công khai.`,
      );
      resetForm();
      onOpenChange(false);
    } catch (errorValue) {
      const issues = extractValidationIssues(errorValue);
      const reasonIssue = issues.find((issue) => issue.path === "reason");

      if (reasonIssue !== undefined) {
        setError(reasonIssue.message);
        return;
      }

      const code = getListingModerationErrorCode(errorValue);

      if (code === "REASON_REQUIRED") {
        setError("Vui lòng nhập lý do từ chối.");
        return;
      }

      toast.error(getListingModerationErrorMessage(errorValue));

      if (shouldRefetchListingOnError(errorValue)) {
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
            Hủy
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
              ? "Tin sẽ bị từ chối. Chủ tin cần chỉnh sửa và gửi duyệt lại nếu muốn hiển thị công khai."
              : "Tin sẽ bị ẩn khỏi công khai và chủ tin không thể tự hiện lại."}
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
              ? "VD: Hình ảnh không rõ ràng, thông tin giá không hợp lệ…"
              : "Nhập lý do ẩn tin đăng (không bắt buộc)…"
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
