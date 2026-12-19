import { ApiError } from "@repo/api-client";
import { ConfirmDialog, toast } from "@repo/ui";
import { Info } from "lucide-react";
import {
  getReviewMutationErrorMessage,
  shouldRefetchReviewOnError,
  useModerateReviewMutation,
  type ReviewModerationStatus,
} from "../../lib/review-mutations";

export interface ReviewModerationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reviewId: number;
  targetStatus: ReviewModerationStatus;
  onForbidden?: () => void;
}

const DIALOG_COPY: Record<
  ReviewModerationStatus,
  {
    title: string;
    description: string;
    confirmLabel: string;
    variant: "primary" | "destructive";
    note: string;
  }
> = {
  hidden: {
    title: "Ẩn đánh giá?",
    description:
      "Đánh giá sẽ không còn hiển thị công khai; người thuê nhận thông báo.",
    confirmLabel: "Ẩn đánh giá",
    variant: "destructive",
    note: "Đánh giá bị ẩn vẫn được lưu lại và có thể hiện công khai trở lại bất cứ lúc nào.",
  },
  visible: {
    title: "Hiện lại đánh giá?",
    description: "Đánh giá sẽ hiển thị công khai trở lại.",
    confirmLabel: "Hiện lại",
    variant: "primary",
    note: "Đánh giá sẽ xuất hiện trở lại trên trang nhà công khai.",
  },
};

export function ReviewModerationDialog({
  open,
  onOpenChange,
  reviewId,
  targetStatus,
  onForbidden,
}: ReviewModerationDialogProps) {
  const mutation = useModerateReviewMutation();
  const copy = DIALOG_COPY[targetStatus];

  const handleConfirm = async () => {
    try {
      await mutation.mutateAsync({ reviewId, status: targetStatus });
      toast.success(
        targetStatus === "hidden"
          ? `Đã ẩn đánh giá #${reviewId}.`
          : `Đã hiện lại đánh giá #${reviewId}.`,
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 403 && onForbidden) {
        onForbidden();
        return;
      }

      toast.error(getReviewMutationErrorMessage(error));

      if (shouldRefetchReviewOnError(error)) {
        onOpenChange(false);
        return;
      }

      throw error;
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) onOpenChange(next);
      }}
      title={copy.title}
      description={`Đánh giá #${reviewId}: ${copy.description}`}
      confirmLabel={copy.confirmLabel}
      variant={copy.variant}
      loading={mutation.isPending}
      onConfirm={handleConfirm}
    >
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>{copy.note}</span>
      </div>
    </ConfirmDialog>
  );
}
