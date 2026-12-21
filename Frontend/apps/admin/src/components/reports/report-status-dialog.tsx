import { ConfirmDialog, Textarea, toast } from "@repo/ui";
import { Info } from "lucide-react";
import { useState } from "react";
import {
  getReportMutationErrorMessage,
  shouldRefetchReportOnError,
  useUpdateReportStatusMutation,
  type ReportStatusUpdate,
} from "../../lib/report-mutations";

export interface ReportStatusDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reportId: number;
  kind: ReportStatusUpdate;
}

const DIALOG_COPY: Record<
  ReportStatusUpdate,
  {
    title: string;
    description: string;
    confirmLabel: string;
    variant: "primary" | "destructive";
    note: string;
  }
> = {
  reviewing: {
    title: "Nhận xử lý báo cáo?",
    description:
      "Báo cáo sẽ chuyển sang trạng thái Đang xử lý và ghi nhận bạn là người xử lý.",
    confirmLabel: "Nhận xử lý",
    variant: "primary",
    note: "Sau khi nhận xử lý, bạn có thể đánh dấu báo cáo là Đã giải quyết hoặc Bỏ qua.",
  },
  resolved: {
    title: "Đánh dấu đã giải quyết?",
    description:
      "Báo cáo sẽ được đóng với trạng thái Đã giải quyết và không thể mở lại.",
    confirmLabel: "Đã giải quyết",
    variant: "primary",
    note: "Hãy chắc chắn bạn đã xử lý xong nội dung được báo cáo trước khi đóng báo cáo.",
  },
  dismissed: {
    title: "Bỏ qua báo cáo?",
    description:
      "Báo cáo sẽ được đóng với trạng thái Đã bỏ qua và không thể mở lại.",
    confirmLabel: "Bỏ qua báo cáo",
    variant: "destructive",
    note: "Chỉ bỏ qua khi báo cáo không đủ căn cứ hoặc không cần xử lý thêm.",
  },
};

export function ReportStatusDialog({
  open,
  onOpenChange,
  reportId,
  kind,
}: ReportStatusDialogProps) {
  const mutation = useUpdateReportStatusMutation();
  const [note, setNote] = useState("");
  const copy = DIALOG_COPY[kind];

  const handleOpenChange = (next: boolean) => {
    if (mutation.isPending) return;

    if (!next) setNote("");
    onOpenChange(next);
  };

  const handleConfirm = async () => {
    const trimmedNote = note.trim();

    try {
      await mutation.mutateAsync({
        reportId,
        status: kind,
        note: trimmedNote === "" ? undefined : trimmedNote,
      });
      toast.success(
        kind === "reviewing"
          ? `Đã nhận xử lý báo cáo #${reportId}.`
          : kind === "resolved"
            ? `Đã giải quyết báo cáo #${reportId}.`
            : `Đã bỏ qua báo cáo #${reportId}.`,
      );
    } catch (error) {
      toast.error(getReportMutationErrorMessage(error));

      if (shouldRefetchReportOnError(error)) {
        onOpenChange(false);
        return;
      }

      throw error;
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={handleOpenChange}
      title={copy.title}
      description={`Báo cáo #${reportId}: ${copy.description}`}
      confirmLabel={copy.confirmLabel}
      variant={copy.variant}
      loading={mutation.isPending}
      onConfirm={handleConfirm}
    >
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
        <span>{copy.note}</span>
      </div>
      <Textarea
        id="report-status-note"
        label="Ghi chú xử lý"
        hint="Không bắt buộc. Ghi chú được lưu vào nhật ký hoạt động."
        rows={3}
        maxLength={500}
        value={note}
        disabled={mutation.isPending}
        placeholder="Ví dụ: Đã liên hệ chủ trọ và yêu cầu gỡ nội dung…"
        onChange={(event) => setNote(event.target.value)}
        className="mt-3 text-sm"
      />
    </ConfirmDialog>
  );
}
