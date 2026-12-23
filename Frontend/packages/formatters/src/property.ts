import type { PropertyType } from "@repo/types";

export const PROPERTY_TYPE_LABEL: Record<PropertyType, string> = {
  phong_tro: "Phòng trọ",
  nha_nguyen_can: "Nhà nguyên căn",
  can_ho_chung_cu: "Căn hộ chung cư",
  can_ho_mini: "Căn hộ mini",
  can_ho_dich_vu: "Căn hộ dịch vụ",
};

export const PROPERTY_TYPE_OPTIONS: ReadonlyArray<{
  value: PropertyType;
  label: string;
  description: string;
}> = [
  {
    value: "phong_tro",
    label: PROPERTY_TYPE_LABEL.phong_tro,
    description: "Dãy phòng trọ cho thuê theo phòng.",
  },
  {
    value: "nha_nguyen_can",
    label: PROPERTY_TYPE_LABEL.nha_nguyen_can,
    description: "Một căn nhà riêng cho thuê nguyên căn.",
  },
  {
    value: "can_ho_chung_cu",
    label: PROPERTY_TYPE_LABEL.can_ho_chung_cu,
    description: "Căn hộ trong tòa nhà chung cư.",
  },
  {
    value: "can_ho_mini",
    label: PROPERTY_TYPE_LABEL.can_ho_mini,
    description: "Căn hộ nhỏ, thường một phòng ngủ.",
  },
  {
    value: "can_ho_dich_vu",
    label: PROPERTY_TYPE_LABEL.can_ho_dich_vu,
    description: "Căn hộ dịch vụ có đầy đủ tiện nghi.",
  },
];

export const propertyTypeLabel = (value: string | null | undefined): string => {
  if (value === null || value === undefined) return "";
  return PROPERTY_TYPE_LABEL[value as PropertyType] ?? value;
};
