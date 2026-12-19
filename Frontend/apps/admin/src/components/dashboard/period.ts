import dayjs from "dayjs";

export type FixedPeriodPreset = "7d" | "30d" | "90d";
export type PeriodPreset = FixedPeriodPreset | "custom";

export interface DateOnlyRange {
  from: string;
  to: string;
}

export interface QueryRange {
  from: string;
  to: string;
}

export const PERIOD_OPTIONS: readonly {
  value: FixedPeriodPreset;
  label: string;
}[] = [
  { value: "7d", label: "7 ngày" },
  { value: "30d", label: "30 ngày" },
  { value: "90d", label: "90 ngày" },
];

const daysOf = (preset: FixedPeriodPreset): number => {
  if (preset === "7d") return 7;
  if (preset === "90d") return 90;
  return 30;
};

const localDate = (dateOnly: string) => {
  const [year, month, day] = dateOnly.split("-").map(Number);
  return dayjs(new Date(year ?? 1, (month ?? 1) - 1, day ?? 1));
};

export const presetDateOnlyRange = (
  preset: FixedPeriodPreset,
): DateOnlyRange => {
  const today = dayjs();

  return {
    from: today.subtract(daysOf(preset) - 1, "day").format("YYYY-MM-DD"),
    to: today.format("YYYY-MM-DD"),
  };
};

export const toQueryRange = (
  preset: PeriodPreset,
  customRange: DateOnlyRange | null,
): QueryRange => {
  if (preset === "custom" && customRange !== null) {
    return {
      from: localDate(customRange.from).startOf("day").toISOString(),
      to: localDate(customRange.to).endOf("day").toISOString(),
    };
  }

  const fixedPreset: FixedPeriodPreset =
    preset === "custom" ? "30d" : preset;
  const today = dayjs();

  return {
    from: today
      .subtract(daysOf(fixedPreset) - 1, "day")
      .startOf("day")
      .toISOString(),
    to: today.endOf("day").toISOString(),
  };
};

export const periodLabelOf = (
  preset: PeriodPreset,
  customRange: DateOnlyRange | null,
): string => {
  if (preset === "custom" && customRange !== null) {
    return `${localDate(customRange.from).format("DD/MM/YYYY")} – ${localDate(customRange.to).format("DD/MM/YYYY")}`;
  }

  if (preset === "7d") return "7 ngày";
  if (preset === "90d") return "90 ngày";
  return "30 ngày";
};
