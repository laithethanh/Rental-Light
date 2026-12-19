import { formatDecimal } from "@repo/formatters";
import type { SystemReport } from "@repo/types";
import { MoneyText } from "@repo/ui";
import type { ReactNode } from "react";
import { cn } from "../../lib/cn";
import { SectionHeading } from "./section-heading";

export interface DashboardPeriodSummaryProps {
  period: SystemReport["period"];
  periodLabel: string;
  isFetching?: boolean;
}

const formatCount = (value: number): string => formatDecimal(value, 0);

interface PeriodMetricProps {
  label: string;
  dotClassName: string;
  value: ReactNode;
  description: string;
}

function PeriodMetric({
  label,
  dotClassName,
  value,
  description,
}: PeriodMetricProps) {
  return (
    <div className="min-w-0 bg-card px-4 py-4 sm:px-5">
      <dt className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        <span
          className={cn("size-1.5 shrink-0 rounded-full", dotClassName)}
          aria-hidden="true"
        />
        {label}
      </dt>
      <dd className="mt-2.5 text-2xl leading-none font-semibold tracking-tight text-foreground tabular-nums">
        {value}
      </dd>
      <dd className="mt-2 text-xs text-muted-foreground">{description}</dd>
    </div>
  );
}

export function DashboardPeriodSummary({
  period,
  periodLabel,
  isFetching = false,
}: DashboardPeriodSummaryProps) {
  return (
    <section
      aria-labelledby="dashboard-period-heading"
      aria-busy={isFetching || undefined}
      className="space-y-3"
    >
      <SectionHeading
        id="dashboard-period-heading"
        title="Phát sinh trong kỳ"
        meta={`(${periodLabel})`}
      />

      <dl
        className={cn(
          "grid gap-px overflow-hidden rounded-xl border border-border bg-border shadow-card transition-opacity sm:grid-cols-3",
          isFetching && "opacity-70",
        )}
      >
        <PeriodMetric
          label="Thanh toán"
          dotClassName="bg-finance-received"
          value={
            <MoneyText
              value={period.paymentAmount}
              className="font-semibold"
            />
          }
          description={`${formatCount(period.paymentCount)} giao dịch`}
        />
        <PeriodMetric
          label="Phí quản lý"
          dotClassName="bg-finance-outstanding"
          value={
            <MoneyText
              value={period.subscriptionPaymentAmount}
              className="font-semibold"
            />
          }
          description={`${formatCount(period.subscriptionPaymentCount)} giao dịch`}
        />
        <PeriodMetric
          label="Người dùng mới"
          dotClassName="bg-admin-accent"
          value={formatCount(period.newUsers)}
          description="Tài khoản đăng ký mới"
        />
      </dl>
    </section>
  );
}
