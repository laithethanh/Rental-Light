import type { MaintenanceRequest } from "@repo/types";
import type { TimelineItem } from "@/components/data/timeline";
import { formatDateTime } from "@/lib/format";

export function buildMaintenanceTimeline(
  request: MaintenanceRequest,
): TimelineItem[] {
  const items: TimelineItem[] = [
    {
      title: "Mới gửi",
      time: formatDateTime(request.createdAt),
      state: "done",
    },
  ];

  const isCanceled = request.status === "canceled";
  const isRejected = request.status === "rejected";
  const isFixed = request.status === "fixed";
  const isProcessing = request.status === "processing";
  const isAssigned = request.assignedTo !== null;

  if (isAssigned) {
    items.push({
      title:
        request.assigneeName === null
          ? "Đã phân công nhân viên xử lý"
          : `Đã phân công cho ${request.assigneeName}`,
      state: "done",
    });
  }

  if (isProcessing || isFixed) {
    items.push({
      title: "Đang xử lý",
      state: isProcessing ? "current" : "done",
    });
  } else if (isAssigned) {
    items.push({ title: "Chờ nhân viên xử lý", state: "current" });
  } else if (!isCanceled && !isRejected) {
    items.push({ title: "Chờ tiếp nhận", state: "current" });
  }

  if (isFixed) {
    items.push({
      title: "Đã sửa xong",
      time: request.resolvedAt === null ? undefined : formatDateTime(request.resolvedAt),
      state: "done",
    });
  }

  if (isRejected) {
    items.push({
      title: "Bị từ chối",
      description:
        request.rejectReason === null || request.rejectReason.trim() === ""
          ? undefined
          : request.rejectReason,
      time: formatDateTime(request.updatedAt),
      state: "done",
    });
  }

  if (isCanceled) {
    items.push({
      title: "Đã huỷ",
      time: formatDateTime(request.updatedAt),
      state: "done",
    });
  }

  return items;
}
