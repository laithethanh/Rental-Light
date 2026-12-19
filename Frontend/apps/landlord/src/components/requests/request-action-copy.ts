export type RequestConfirmAction =
  | "confirm"
  | "viewed"
  | "no_show"
  | "accept_occupant";

export const REQUEST_CONFIRM_COPY: Record<
  RequestConfirmAction,
  { title: string; description: string; confirmLabel: string }
> = {
  confirm: {
    title: "Xác nhận lịch xem phòng?",
    description:
      "Khách sẽ nhận thông báo lịch hẹn đã được xác nhận. Bạn có thể đánh dấu đã xem phòng sau khi khách đến.",
    confirmLabel: "Xác nhận lịch hẹn",
  },
  viewed: {
    title: "Đánh dấu khách đã xem phòng?",
    description:
      "Trạng thái chuyển sang “Đã xem phòng”. Dùng khi khách đã đến và hoàn tất buổi xem.",
    confirmLabel: "Đã xem phòng",
  },
  no_show: {
    title: "Đánh dấu khách không đến?",
    description:
      "Trạng thái chuyển sang “Không đến”. Dùng khi khách không có mặt theo lịch hẹn.",
    confirmLabel: "Khách không đến",
  },
  accept_occupant: {
    title: "Thêm khách vào hợp đồng đang hiệu lực?",
    description:
      "Khách sẽ được thêm làm người ở của hợp đồng đang hiệu lực cho phòng này. Yêu cầu xem phòng chuyển sang “Hoàn tất”.",
    confirmLabel: "Thêm người ở",
  },
};
