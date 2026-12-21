import { extractValidationIssues } from "@repo/api-client";
import { Button, Modal, Textarea, toast } from "@repo/ui";
import { TriangleAlert } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import {
  getLandlordKycErrorCode,
  getLandlordMutationErrorMessage,
  shouldRefetchLandlordApplicationOnError,
  useRejectLandlordMutation,
  useSuspendLandlordMutation,
} from "../../lib/landlord-kyc-mutations";

export type LandlordReasonDialogKind = "reject" | "suspend";

export interface LandlordReasonDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number;
  userName: string;
  kind: LandlordReasonDialogKind;
}

const MAX_REASON_LENGTH = 500;

export function LandlordReasonDialog({
  open,
  onOpenChange,
  userId,
  userName,
  kind,
}: LandlordReasonDialogProps) {
  const formId = useId();
  const rejectMutation = useRejectLandlordMutation();
  const suspendMutation = useSuspendLandlordMutation();
  const mutation = kind === "reject" ? rejectMutation : suspendMutation;
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  const isReject = kind === "reject";
  const title = isReject
    ? "Từ chối hồ sơ chủ trọ"
    : "Đình chỉ tài khoản chủ trọ";
  const description = isReject
    ? `Nhập lý do từ chối hồ sơ của ${userName}. Lý do sẽ được gửi tới chủ trọ.`
    : `Nhập lý do đình chỉ tài khoản chủ trọ ${userName}. Lý do sẽ được gửi tới chủ trọ.`;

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

    if (trimmed.length === 0) {
      setError(
        isReject
          ? "Vui lòng nhập lý do từ chối."
          : "Vui lòng nhập lý do đình chỉ.",
      );
      return;
    }

    if (trimmed.length > MAX_REASON_LENGTH) {
      setError(`Lý do không được vượt quá ${MAX_REASON_LENGTH} ký tự.`);
      return;
    }

    setError(undefined);

    try {
      await mutation.mutateAsync({ userId, reason: trimmed });
      toast.success(
        isReject
          ? `Đã từ chối hồ sơ chủ trọ của ${userName}.`
          : `Đã đình chỉ tài khoản chủ trọ ${userName}.`,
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

      const code = getLandlordKycErrorCode(errorValue);

      if (code === "REASON_REQUIRED") {
        setError(
          isReject
            ? "Vui lòng nhập lý do từ chối."
            : "Vui lòng nhập lý do đình chỉ.",
        );
        return;
      }

      toast.error(getLandlordMutationErrorMessage(errorValue));

      if (shouldRefetchLandlordApplicationOnError(errorValue)) {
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
            {isReject ? "Từ chối hồ sơ" : "Đình chỉ tài khoản"}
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
        {isReject ? (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Hồ sơ sẽ bị từ chối và chủ trọ cần nộp lại hồ sơ để được xét duyệt
            lại.
          </p>
        ) : (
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
              Toàn bộ nhà đang được đăng công khai sẽ bị ẩn và phiên đăng nhập
              bị thu hồi.
            </span>
          </div>
        )}

        <Textarea
          label={isReject ? "Lý do từ chối" : "Lý do đình chỉ"}
          required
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
              ? "Nhập lý do từ chối hồ sơ…"
              : "Nhập lý do đình chỉ tài khoản…"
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
