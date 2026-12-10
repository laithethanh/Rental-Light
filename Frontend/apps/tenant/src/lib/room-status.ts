export interface RoomStatusMeta {
  label: string;
  className: string;
  available: boolean;
}

const DEFAULT_META: RoomStatusMeta = {
  label: "Không rõ",
  className: "bg-status-gray-bg text-status-gray-fg",
  available: false,
};

export const ROOM_STATUS_META: Record<string, RoomStatusMeta> = {
  available: {
    label: "Còn trống",
    className: "bg-status-green-bg text-status-green-fg",
    available: true,
  },
  reserved: {
    label: "Đã giữ chỗ",
    className: "bg-status-yellow-bg text-status-yellow-fg",
    available: false,
  },
  partially_rented: {
    label: "Đang ở ghép",
    className: "bg-status-indigo-bg text-status-indigo-fg",
    available: false,
  },
  full: {
    label: "Đã thuê",
    className: "bg-status-gray-bg text-status-gray-fg",
    available: false,
  },
  maintenance: {
    label: "Bảo trì",
    className: "bg-status-yellow-bg text-status-yellow-fg",
    available: false,
  },
};

export function getRoomStatusMeta(status: string): RoomStatusMeta {
  return ROOM_STATUS_META[status] ?? { ...DEFAULT_META, label: status };
}
