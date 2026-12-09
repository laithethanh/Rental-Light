export * from "@repo/contracts";

export const passwordScoreMeta = [
  { label: "Quá ngắn", color: "bg-destructive" },
  { label: "Yếu", color: "bg-orange-500" },
  { label: "Trung bình", color: "bg-amber-500" },
  { label: "Khá", color: "bg-lime-500" },
  { label: "Mạnh", color: "bg-emerald-500" },
] as const;
