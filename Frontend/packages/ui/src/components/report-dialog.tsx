import { useEffect, useState, type FormEvent } from "react";
import {
  REPORT_REASONS,
  type CreateReportInput,
  type ReportReason,
  type ReportTargetType,
} from "@repo/types";
import { Button } from "./button";
import { Modal } from "./modal";
import { Select, Textarea } from "./field";

const REASON_LABEL: Record<ReportReason, string> = {
  fraud: "Lừa đảo / gian lận",
  wrong_info: "Thông tin sai lệch",
  inappropriate: "Nội dung không phù hợp",
  spam: "Spam / quảng cáo",
  other: "Lý do khác",
};

export interface ReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  targetType: ReportTargetType;
  targetId: number;
  targetLabel?: string;
  onSubmit: (input: CreateReportInput) => void | Promise<void>;
  pending?: boolean;
  error?: string | null;
}

export function ReportDialog({
  open,
  onOpenChange,
  targetType,
  targetId,
  targetLabel,
  onSubmit,
  pending = false,
  error,
}: ReportDialogProps) {
  const [reason, setReason] = useState<ReportReason>("wrong_info");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (open) {
      setReason("wrong_info");
      setDescription("");
    }
  }, [open]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = description.trim();

    void onSubmit({
      targetType,
      targetId,
      reason,
      ...(trimmed === "" ? {} : { description: trimmed }),
    });
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Gửi báo cáo"
      description={
        targetLabel !== undefined && targetLabel !== ""
          ? `Báo cáo: ${targetLabel}`
          : "Cho chúng tôi biết vấn đề bạn gặp phải."
      }
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <Select
          label="Lý do"
          value={reason}
          onChange={(event) => setReason(event.target.value as ReportReason)}
          required
        >
          {REPORT_REASONS.map((value) => (
            <option key={value} value={value}>
              {REASON_LABEL[value]}
            </option>
          ))}
        </Select>

        <Textarea
          label="Mô tả chi tiết"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Mô tả thêm để chúng tôi xử lý nhanh hơn (không bắt buộc)"
          maxLength={1000}
          hint={`${description.length}/1000 ký tự`}
        />

        {error !== undefined && error !== null && error !== "" ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={pending}
          >
            Hủy
          </Button>
          <Button type="submit" loading={pending}>
            Gửi báo cáo
          </Button>
        </div>
      </form>
    </Modal>
  );
}
