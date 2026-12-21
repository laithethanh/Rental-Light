import Link from "next/link";
import {
  ArrowRight,
  CalendarRange,
  FileSignature,
  FileText,
  House,
  MapPin,
} from "lucide-react";
import type { ContractSummary } from "@repo/types";
import { StatusBadge } from "@/components/data/status-badge";
import { Button } from "@/components/ui/button";
import { formatDateRange, formatMoney } from "@/lib/format";

export function ContractCard({ contract }: { contract: ContractSummary }) {
  const needsSignature = contract.status === "pending_signature";
  const isDraft = contract.status === "draft";

  return (
    <article className="rounded-2xl border border-border bg-surface-raised p-4 shadow-card transition-shadow hover:shadow-pop sm:p-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
          <FileText className="size-5" aria-hidden />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold text-foreground">
              Phòng {contract.room.roomNumber} — {contract.room.house.name}
            </h2>
            <StatusBadge domain="contract" status={contract.status} />
          </div>

          <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" aria-hidden />
            {contract.room.house.address}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <CalendarRange className="size-4 shrink-0" aria-hidden />
              <span className="font-medium text-foreground">
                {formatDateRange(contract.startDate, contract.endDate)}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <House className="size-4 shrink-0" aria-hidden />
              <span className="font-semibold text-[var(--accent-price)]">
                {formatMoney(contract.monthlyRent, { unit: "tháng" })}
              </span>
            </span>
          </div>

          <p className="mt-2 text-xs text-muted-foreground">
            Mã hợp đồng{" "}
            <span className="font-medium text-foreground">
              {contract.contractCode}
            </span>
          </p>
        </div>
      </div>

      {isDraft && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-muted px-3 py-2 text-xs font-semibold text-muted-foreground">
          <FileText className="size-4 shrink-0" aria-hidden />
          Hợp đồng đang soạn thảo — chưa có hiệu lực.
        </div>
      )}

      {needsSignature && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-status-yellow-bg px-3 py-2 text-xs font-semibold text-status-yellow-fg">
          <FileSignature className="size-4 shrink-0" aria-hidden />
          Hợp đồng đang chờ ký — mở chi tiết để xem điều khoản.
        </div>
      )}

      <div className="mt-4 flex justify-end">
        <Button
          variant="outline"
          size="lg"
          className="h-9 gap-1.5"
          nativeButton={false}
          render={<Link href={`/tai-khoan/hop-dong/${contract.id}`} />}
        >
          Xem chi tiết
          <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </article>
  );
}
