import type { ReadingDraftStatus } from "./reading-draft";

export const READING_STATUS_META: Record<
  ReadingDraftStatus,
  { label: string; className: string }
> = {
  saved: {
    label: "Đã lưu",
    className: "bg-status-green-bg text-status-green-fg",
  },
  untouched: {
    label: "Chưa nhập",
    className: "bg-status-gray-bg text-status-gray-fg",
  },
  changed: {
    label: "Chưa lưu",
    className: "bg-status-yellow-bg text-status-yellow-fg",
  },
  error: {
    label: "Lỗi",
    className: "bg-status-red-bg text-status-red-fg",
  },
};
