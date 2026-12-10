import type { ServiceSummary } from "@repo/types";
import Decimal from "decimal.js";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const CALC_TYPE_LABEL: Record<string, string> = {
  meter: "Theo đồng hồ",
  per_person: "Theo người",
  per_room: "Theo phòng",
  per_quantity: "Theo số lượng",
};

function effectivePrice(service: ServiceSummary): string {
  try {
    return new Decimal(service.customPrice).gt(0)
      ? service.customPrice
      : service.price;
  } catch {
    return service.price;
  }
}

export function ServiceList({
  services,
  className,
}: {
  services: ServiceSummary[];
  className?: string;
}) {
  if (services.length === 0) {
    return (
      <p className={cn("text-sm text-muted-foreground", className)}>
        Giá thuê đã bao gồm các chi phí cơ bản. Chủ trọ chưa cập nhật bảng giá
        dịch vụ riêng.
      </p>
    );
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-surface-raised",
        className,
      )}
    >
      <div className="hidden grid-cols-[minmax(0,1fr)_140px_180px] gap-4 border-b border-border bg-surface-sunken px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid">
        <span>Dịch vụ</span>
        <span>Cách tính</span>
        <span className="text-right">Đơn giá</span>
      </div>
      <ul className="divide-y divide-border">
        {services.map((service) => (
          <li
            key={service.id}
            className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_140px_180px] sm:items-center sm:gap-4"
          >
            <span className="font-medium text-foreground">{service.name}</span>
            <span className="text-xs text-muted-foreground sm:text-sm">
              {CALC_TYPE_LABEL[service.calcType] ?? service.calcType}
            </span>
            <span className="tabular-nums font-semibold text-foreground sm:text-right">
              {formatMoney(effectivePrice(service), {
                unit: service.unit,
              })}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
