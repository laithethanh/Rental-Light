import type {
  AssetConditionStatus,
  RoomPropertyType,
  RoomStatus,
  ServiceCalcType,
  StatusVariant,
} from "@repo/types";

const VIETNAMESE_MAP: Record<string, string> = {
  đ: "d",
  Đ: "d",
  ă: "a",
  â: "a",
  á: "a",
  à: "a",
  ả: "a",
  ã: "a",
  ạ: "a",
  ắ: "a",
  ằ: "a",
  ẳ: "a",
  ẵ: "a",
  ặ: "a",
  ấ: "a",
  ầ: "a",
  ẩ: "a",
  ẫ: "a",
  ậ: "a",
  ê: "e",
  é: "e",
  è: "e",
  ẻ: "e",
  ẽ: "e",
  ẹ: "e",
  ế: "e",
  ề: "e",
  ể: "e",
  ễ: "e",
  ệ: "e",
  ô: "o",
  ơ: "o",
  ó: "o",
  ò: "o",
  ỏ: "o",
  õ: "o",
  ọ: "o",
  ố: "o",
  ồ: "o",
  ổ: "o",
  ỗ: "o",
  ộ: "o",
  ớ: "o",
  ờ: "o",
  ở: "o",
  ỡ: "o",
  ợ: "o",
  ư: "u",
  ú: "u",
  ù: "u",
  ủ: "u",
  ũ: "u",
  ụ: "u",
  ứ: "u",
  ừ: "u",
  ử: "u",
  ữ: "u",
  ự: "u",
  í: "i",
  ì: "i",
  ỉ: "i",
  ĩ: "i",
  ị: "i",
  ý: "y",
  ỳ: "y",
  ỷ: "y",
  ỹ: "y",
  ỵ: "y",
};

export const slugify = (value: string): string =>
  value
    .normalize("NFC")
    .split("")
    .map((char) => VIETNAMESE_MAP[char] ?? char)
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 255);

export const toMoneyInput = (value: string | null | undefined): string => {
  if (value === null || value === undefined || value.trim() === "") return "";
  const trimmed = value.trim();
  if (!trimmed.includes(".")) return trimmed;
  const normalized = trimmed.replace(/0+$/, "").replace(/\.$/, "");
  return normalized === "" ? "0" : normalized;
};

export const sanitizeMoneyInput = (value: string): string => {
  const cleaned = value.replace(/[^\d.]/g, "");
  const [integerPart = "", ...fractionParts] = cleaned.split(".");
  const fraction = fractionParts.join("").slice(0, 2);
  if (integerPart === "" && fraction === "") return "";
  return fraction === "" ? integerPart : `${integerPart}.${fraction}`;
};

export const sanitizeQuantityInput = (value: string): string => {
  const cleaned = value.replace(/[^\d.]/g, "");
  const [integerPart = "", ...fractionParts] = cleaned.split(".");
  const fraction = fractionParts.join("").slice(0, 2);
  if (integerPart === "" && fraction === "") return "";
  return fraction === "" ? integerPart : `${integerPart}.${fraction}`;
};

export interface StatusMetaView {
  label: string;
  variant: StatusVariant;
}

export const ROOM_STATUS_META: Record<RoomStatus, StatusMetaView> = {
  available: { label: "Còn trống", variant: "green" },
  reserved: { label: "Đã giữ chỗ", variant: "yellow" },
  partially_rented: { label: "Cho thuê một phần", variant: "indigo" },
  full: { label: "Đã kín phòng", variant: "gray" },
  maintenance: { label: "Đang sửa chữa", variant: "red" },
};

export const ROOM_PROPERTY_TYPE_LABEL: Record<RoomPropertyType, string> = {
  phong_tro: "Phòng trọ",
  o_ghep: "Ở ghép",
  nha_nguyen_can: "Nhà nguyên căn",
  can_ho_chung_cu: "Căn hộ chung cư",
  can_ho_mini: "Căn hộ mini",
  can_ho_dich_vu: "Căn hộ dịch vụ",
};

export const ASSET_CONDITION_LABEL: Record<AssetConditionStatus, string> = {
  good: "Tốt",
  damaged: "Hư hỏng",
  needs_repair: "Cần sửa",
  missing: "Mất",
};

export const SERVICE_CALC_TYPE_LABEL: Record<ServiceCalcType, string> = {
  meter: "Theo đồng hồ",
  per_person: "Theo người",
  per_room: "Theo phòng",
  per_quantity: "Theo số lượng",
};

export const SERVICE_CALC_TYPE_HINT: Record<ServiceCalcType, string> = {
  meter: "Tính theo chỉ số đồng hồ tiêu thụ",
  per_person: "Tính theo số người đang ở",
  per_room: "Mỗi phòng một mức cố định",
  per_quantity: "Tính theo số lượng sử dụng",
};

export const STATUS_VARIANT_CLASS: Record<StatusVariant, string> = {
  green: "bg-status-green-bg text-status-green-fg",
  indigo: "bg-status-indigo-bg text-status-indigo-fg",
  yellow: "bg-status-yellow-bg text-status-yellow-fg",
  red: "bg-status-red-bg text-status-red-fg",
  gray: "bg-status-gray-bg text-status-gray-fg",
};

export const floorLabel = (floor: number | null): string =>
  floor === null ? "Không rõ tầng" : `Tầng ${floor}`;
