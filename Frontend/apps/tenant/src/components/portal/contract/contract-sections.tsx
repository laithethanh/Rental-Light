import {
  Building2,
  CalendarClock,
  CalendarDays,
  CreditCard,
  House,
  MapPin,
  Phone,
  Users,
  Wallet,
} from "lucide-react";
import type {
  ContractDetail,
  ContractOccupant,
  ContractRentChange,
} from "@repo/types";
import type { ReactNode } from "react";
import { Timeline, type TimelineItem } from "@/components/data/timeline";
import { formatDate, formatMoney, formatPhone } from "@/lib/format";

const telHref = (phone: string | null | undefined): string | null => {
  if (typeof phone !== "string") {
    return null;
  }

  const normalized = phone.replace(/[^\d+]/g, "");

  return normalized === "" ? null : `tel:${normalized}`;
};

function SectionCard({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3.5 sm:px-5">
        <h2 id={`${id}-title`} className="text-h3 font-bold text-foreground">
          {title}
        </h2>
        {action}
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

function DataItem({
  label,
  value,
  icon,
  className,
}: {
  label: string;
  value: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {icon}
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-semibold text-foreground">{value}</dd>
    </div>
  );
}

function QuietMessage({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl bg-surface-sunken/70 px-3.5 py-3 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function GeneralSection({ contract }: { contract: ContractDetail }) {
  const phone = telHref(contract.landlord.phone);

  return (
    <SectionCard id="contract-general" title="Thông tin chung">
      <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        <DataItem
          label="Nhà"
          icon={<House className="size-3.5" aria-hidden />}
          value={contract.room.house.name}
        />
        <DataItem
          label="Phòng"
          icon={<Building2 className="size-3.5" aria-hidden />}
          value={contract.room.roomNumber}
        />
        <DataItem
          label="Địa chỉ"
          icon={<MapPin className="size-3.5" aria-hidden />}
          value={contract.room.house.address}
          className="sm:col-span-2"
        />
        <DataItem
          label="Bắt đầu"
          icon={<CalendarDays className="size-3.5" aria-hidden />}
          value={formatDate(contract.startDate)}
        />
        <DataItem
          label="Kết thúc"
          icon={<CalendarDays className="size-3.5" aria-hidden />}
          value={formatDate(contract.endDate)}
        />
        <DataItem
          label="Chủ nhà"
          icon={<Users className="size-3.5" aria-hidden />}
          value={
            phone === null ? (
              contract.landlord.fullName
            ) : (
              <a
                href={phone}
                className="inline-flex items-center gap-1.5 underline-offset-4 hover:underline"
              >
                {contract.landlord.fullName}
                <Phone className="size-3.5" aria-hidden />
              </a>
            )
          }
        />
        <DataItem
          label="Báo trước khi trả phòng"
          icon={<CalendarClock className="size-3.5" aria-hidden />}
          value={`${contract.noticeDays} ngày`}
        />
        <DataItem
          label="Ngày ký hợp đồng"
          value={
            contract.signedAt === null
              ? "Chưa ký"
              : formatDate(contract.signedAt)
          }
        />
      </dl>

      {contract.note !== null && contract.note.trim() !== "" && (
        <div className="mt-4 rounded-xl bg-surface-sunken/70 p-3.5">
          <p className="text-xs font-medium text-muted-foreground">Ghi chú</p>
          <p className="mt-1 whitespace-pre-line text-sm text-foreground">
            {contract.note}
          </p>
        </div>
      )}
    </SectionCard>
  );
}

function currentRentOf(contract: ContractDetail): string {
  const today = new Date().toLocaleDateString("en-CA");
  const applicable = contract.rentChanges
    .filter((change) => change.effectiveFrom.slice(0, 10) <= today)
    .sort(
      (a, b) =>
        a.effectiveFrom.localeCompare(b.effectiveFrom) || a.id - b.id,
    );

  return applicable.at(-1)?.newRent ?? contract.monthlyRent;
}

export function FinanceSection({ contract }: { contract: ContractDetail }) {
  const cycle = Number(contract.paymentCycle);
  const currentRent = currentRentOf(contract);

  return (
    <SectionCard id="contract-finance" title="Tài chính">
      <div className="flex items-end justify-between gap-3 border-b border-border/60 pb-3">
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Wallet className="size-4" aria-hidden />
          Tiền thuê hiện tại
        </span>
        <span className="text-xl font-extrabold tracking-tight text-[var(--accent-price)]">
          {formatMoney(currentRent)}
        </span>
      </div>

      <dl className="mt-1">
        <div className="flex items-center justify-between gap-3 border-b border-border/60 py-2.5 last:border-0">
          <dt className="flex items-center gap-1.5 text-sm text-muted-foreground">
            <CreditCard className="size-4" aria-hidden />
            Tiền cọc
          </dt>
          <dd className="text-sm font-semibold tabular-nums text-foreground">
            {formatMoney(contract.depositAmount)}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 border-b border-border/60 py-2.5 last:border-0">
          <dt className="text-sm text-muted-foreground">Kỳ thanh toán</dt>
          <dd className="text-sm font-semibold text-foreground">
            {Number.isFinite(cycle) && cycle > 0 ? `${cycle} tháng` : "—"}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 border-b border-border/60 py-2.5 last:border-0">
          <dt className="text-sm text-muted-foreground">Hạn đóng tiền</dt>
          <dd className="text-sm font-semibold text-foreground">
            Ngày {contract.paymentDueDay} hàng tháng
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 py-2.5">
          <dt className="text-sm text-muted-foreground">Báo trước</dt>
          <dd className="text-sm font-semibold text-foreground">
            {contract.noticeDays} ngày
          </dd>
        </div>
      </dl>
    </SectionCard>
  );
}

function initials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);
  const last = parts.at(-1) ?? "";
  return last.slice(0, 1).toUpperCase() || "?";
}

function OccupantRow({ occupant }: { occupant: ContractOccupant }) {
  return (
    <li className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-bold text-secondary-foreground">
        {initials(occupant.fullName)}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="text-sm font-semibold text-foreground">
            {occupant.fullName}
          </p>
          {occupant.isRepresentative && (
            <span className="rounded-full bg-status-indigo-bg px-2 py-0.5 text-xs font-semibold text-status-indigo-fg">
              Đại diện
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {occupant.phone === null ? (
            "Số điện thoại: chỉ chủ nhà xem"
          ) : (
            <a
              href={telHref(occupant.phone) ?? undefined}
              className="underline-offset-4 hover:underline"
            >
              {formatPhone(occupant.phone)}
            </a>
          )}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Vào ở {formatDate(occupant.moveInDate)}
          {occupant.moveOutDate !== null &&
            ` · rời đi ${formatDate(occupant.moveOutDate)}`}
        </p>
      </div>
    </li>
  );
}

export function OccupantsSection({ contract }: { contract: ContractDetail }) {
  const occupants = contract.occupants;

  return (
    <SectionCard
      id="contract-occupants"
      title="Người ở"
      action={
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
          {occupants.length}
        </span>
      }
    >
      {occupants.length === 0 ? (
        <QuietMessage>Chưa có thông tin người ở.</QuietMessage>
      ) : (
        <ul className="divide-y divide-border/60">
          {occupants.map((occupant) => (
            <OccupantRow key={occupant.id} occupant={occupant} />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function buildRentTimeline(
  contract: ContractDetail,
): TimelineItem[] {
  const changes = [...contract.rentChanges].sort((a, b) =>
    a.effectiveFrom.localeCompare(b.effectiveFrom),
  );
  let previous: string = contract.monthlyRent;

  return changes.map((change: ContractRentChange) => {
    const item: TimelineItem = {
      title: `${formatMoney(previous)} → ${formatMoney(change.newRent)}`,
      time: `Từ ${formatDate(change.effectiveFrom)}`,
      state: "done",
    };

    if (change.reason !== null && change.reason.trim() !== "") {
      item.description = change.reason;
    }

    previous = change.newRent;

    return item;
  });
}

export function RentChangesSection({ contract }: { contract: ContractDetail }) {
  const items = buildRentTimeline(contract);

  return (
    <SectionCard id="contract-rent-changes" title="Lịch sử điều chỉnh giá">
      {items.length === 0 ? (
        <QuietMessage>Chưa có điều chỉnh giá.</QuietMessage>
      ) : (
        <Timeline items={items} />
      )}
    </SectionCard>
  );
}
