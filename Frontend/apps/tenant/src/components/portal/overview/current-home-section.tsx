"use client";

import dayjs from "dayjs";
import type { ContractSummary, Deposit, RentalRequest } from "@repo/types";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  House,
  MapPin,
  Phone,
} from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/data/empty-state";
import { StatusBadge } from "@/components/data/status-badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime, formatMoney } from "@/lib/format";
import { useActiveContract, useActiveDeposits, useActiveRentalRequests } from "./queries";

const telHref = (phone: string | null | undefined): string | null => {
  if (typeof phone !== "string") {
    return null;
  }

  const normalized = phone.replace(/[^\d+]/g, "");

  return normalized === "" ? null : `tel:${normalized}`;
};

function HeroSkeleton() {
  return (
    <div className="space-y-3">
      <div className="h-6 w-32 animate-pulse rounded bg-muted" />
      <div className="h-52 animate-pulse rounded-2xl border border-border bg-surface-raised" />
    </div>
  );
}

function HeroError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-3">
      <h2 className="text-h2 font-bold text-foreground">Nhà của tôi</h2>
      <div className="flex flex-col items-start gap-3 rounded-2xl border border-border bg-surface-raised px-5 py-6 text-sm text-muted-foreground shadow-card sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2">
          <MapPin className="size-4 shrink-0 text-status-red-fg" aria-hidden />
          {message}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface-raised px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Thử lại
        </button>
      </div>
    </div>
  );
}

function ActiveContractCard({ contract }: { contract: ContractSummary }) {
  const phone = telHref(contract.landlord.phone);

  return (
    <section aria-labelledby="my-home-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="my-home-title" className="text-h2 font-bold text-foreground">
          Nhà của tôi
        </h2>
        <StatusBadge domain="contract" status={contract.status} withDot />
      </div>

      <article className="home-rise overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card lg:grid lg:grid-cols-[minmax(0,20rem)_1fr]">
        <div className="relative flex min-h-44 items-center justify-center overflow-hidden bg-gradient-to-br from-primary/10 via-secondary to-muted p-6 lg:min-h-full">
          <span
            aria-hidden
            className="absolute -right-10 -top-10 size-40 rounded-full border border-primary/15"
          />
          <span
            aria-hidden
            className="absolute -bottom-12 -left-8 size-44 rounded-full border border-primary/10"
          />
          <div className="relative flex flex-col items-center gap-3 text-center">
            <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-surface-raised text-primary shadow-card">
              <Building2 className="size-8" aria-hidden />
            </span>
            <span className="rounded-full bg-surface-raised/90 px-3 py-1 text-xs font-semibold text-foreground shadow-card">
              Phòng {contract.room.roomNumber}
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-sm font-medium text-muted-foreground">Đang thuê</p>
          <h3 className="mt-1 text-h2 font-bold text-foreground">
            {contract.room.house.name}
          </h3>
          <p className="mt-1.5 flex items-start gap-1.5 text-sm text-muted-foreground">
            <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
            {contract.room.house.address}
          </p>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-surface-sunken/70 p-3">
              <p className="text-xs text-muted-foreground">Hợp đồng đến</p>
              <p className="mt-0.5 text-sm font-semibold text-foreground">
                {formatDate(contract.endDate)}
              </p>
            </div>
            <div className="rounded-xl bg-surface-sunken/70 p-3">
              <p className="text-xs text-muted-foreground">Tiền thuê</p>
              <p className="mt-0.5 text-sm font-semibold text-[var(--accent-price)]">
                {formatMoney(contract.monthlyRent, { unit: "tháng" })}
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              nativeButton={false}
              render={<Link href="/tai-khoan/hop-dong" />}
              className="gap-1.5"
            >
              Xem hợp đồng
              <ArrowRight className="size-4" aria-hidden />
            </Button>
            {phone !== null && (
              <Button
                variant="outline"
                nativeButton={false}
                render={<a href={phone} />}
                className="gap-1.5"
              >
                <Phone className="size-4" aria-hidden />
                Gọi chủ nhà
              </Button>
            )}
          </div>
        </div>
      </article>
    </section>
  );
}

function UpcomingCard({ deposit, rental }: { deposit?: Deposit; rental?: RentalRequest }) {
  const houseName = deposit?.room.house.name ?? rental?.room.house.name ?? "Nhà đã chọn";
  const roomNumber = deposit?.room.roomNumber ?? rental?.room.roomNumber ?? "";
  const address = deposit?.room.house.address ?? rental?.room.house.address ?? "";
  const isDeposit = deposit !== undefined;

  const status = isDeposit ? deposit.status : rental?.status;
  const domain = isDeposit ? "deposit" : "rental_request";

  const appointmentPast =
    rental !== undefined &&
    rental.appointmentDate !== "" &&
    dayjs(rental.appointmentDate).isValid() &&
    dayjs(rental.appointmentDate).isBefore(dayjs(), "day");

  const nextStep = isDeposit
    ? deposit.status === "held"
      ? "Bạn đã giữ phòng. Chủ nhà sẽ liên hệ để hoàn tất hợp đồng."
      : "Hoàn tất thanh toán cọc để chính thức giữ phòng."
    : appointmentPast
      ? "Lịch xem phòng đã qua. Vui lòng liên hệ chủ trọ để đặt lịch mới hoặc xem trạng thái yêu cầu."
      : "Lịch xem phòng đã được xác nhận. Hãy có mặt đúng giờ.";

  const href = isDeposit ? "/tai-khoan/coc" : "/tai-khoan/yeu-cau-thue";
  const cta = isDeposit ? "Xem cọc" : "Xem yêu cầu";

  return (
    <section aria-labelledby="my-home-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="my-home-title" className="text-h2 font-bold text-foreground">
          Nhà của tôi
        </h2>
        {status !== undefined && <StatusBadge domain={domain} status={status} withDot />}
      </div>

      <article className="home-rise overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card lg:grid lg:grid-cols-[minmax(0,20rem)_1fr]">
        <div className="relative flex min-h-44 items-center justify-center overflow-hidden bg-gradient-to-br from-status-indigo-bg via-secondary to-muted p-6 lg:min-h-full">
          <span
            aria-hidden
            className="absolute -right-10 -top-10 size-40 rounded-full border border-status-indigo-fg/15"
          />
          <div className="relative flex flex-col items-center gap-3 text-center">
            <span className="inline-flex size-16 items-center justify-center rounded-2xl bg-surface-raised text-status-indigo-fg shadow-card">
              <CalendarClock className="size-8" aria-hidden />
            </span>
            {roomNumber !== "" && (
              <span className="rounded-full bg-surface-raised/90 px-3 py-1 text-xs font-semibold text-foreground shadow-card">
                Phòng {roomNumber}
              </span>
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <p className="text-sm font-medium text-muted-foreground">Bạn sắp dọn vào</p>
          <h3 className="mt-1 text-h2 font-bold text-foreground">{houseName}</h3>
          {address !== "" && (
            <p className="mt-1.5 flex items-start gap-1.5 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden />
              {address}
            </p>
          )}

          {rental !== undefined && rental.appointmentDate !== "" && (
            <p className="mt-4 rounded-xl bg-surface-sunken/70 px-3 py-2 text-sm text-foreground">
              Lịch xem phòng:{" "}
              <span className="font-semibold">
                {formatDateTime(rental.appointmentDate)}
              </span>
            </p>
          )}

          <p className="mt-4 text-sm text-muted-foreground">{nextStep}</p>

          <div className="mt-5">
            <Button
              nativeButton={false}
              render={<Link href={href} />}
              className="gap-1.5"
            >
              {cta}
              <ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      </article>
    </section>
  );
}

export function CurrentHomeSection() {
  const contract = useActiveContract();
  const deposits = useActiveDeposits();
  const rentals = useActiveRentalRequests();

  if (contract.isLoading) {
    return <HeroSkeleton />;
  }

  if (contract.isError) {
    return (
      <HeroError
        message="Không tải được thông tin hợp đồng đang thuê. Vui lòng thử lại."
        onRetry={() => void contract.refetch()}
      />
    );
  }

  if (contract.data != null) {
    return <ActiveContractCard contract={contract.data} />;
  }

  if (deposits.isLoading || rentals.isLoading) {
    return <HeroSkeleton />;
  }

  const deposit =
    deposits.data?.find((item) => item.status === "held") ?? deposits.data?.[0];
  const rental =
    rentals.data?.find((item) => item.status === "confirmed") ?? rentals.data?.[0];

  if (deposit !== undefined || rental !== undefined) {
    return <UpcomingCard deposit={deposit} rental={rental} />;
  }

  const housingErrorSources = [
    deposits.isError ? "khoản cọc" : null,
    rentals.isError ? "lịch xem phòng" : null,
  ].filter((label): label is string => label !== null);

  if (housingErrorSources.length > 0) {
    return (
      <HeroError
        message={`Không tải được ${housingErrorSources.join(" và ")}. Vui lòng thử lại.`}
        onRetry={() => {
          if (deposits.isError) void deposits.refetch();
          if (rentals.isError) void rentals.refetch();
        }}
      />
    );
  }

  return (
    <section aria-labelledby="my-home-title" className="space-y-3">
      <h2 id="my-home-title" className="text-h2 font-bold text-foreground">
        Nhà của tôi
      </h2>
      <EmptyState
        icon={<House className="size-6" aria-hidden />}
        title="Bạn chưa thuê phòng nào"
        description="Khi bạn đặt cọc hoặc có hợp đồng, thông tin nơi ở sẽ xuất hiện tại đây."
        action={
          <Button
            nativeButton={false}
            render={<Link href="/tin-dang" />}
            className="gap-1.5"
          >
            Tìm phòng ngay
            <ArrowRight className="size-4" aria-hidden />
          </Button>
        }
      />
    </section>
  );
}
