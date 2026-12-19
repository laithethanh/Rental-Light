import { formatDecimal } from "@repo/formatters";
import type { SystemReport } from "@repo/types";
import { MoneyText, StatCard } from "@repo/ui";
import {
  Building2,
  ClipboardCheck,
  FileSignature,
  Flag,
  LayoutList,
  ReceiptText,
  Star,
  Users,
  Wallet,
} from "lucide-react";
import { CompositionBar, CompositionLegend } from "./composition-bar";

export interface DashboardKpisProps {
  overview: SystemReport["overview"];
}

const formatCount = (value: number): string => formatDecimal(value, 0);

export function DashboardKpis({ overview }: DashboardKpisProps) {
  const {
    users,
    landlords,
    houses,
    listings,
    contracts,
    bills,
    reports,
    reviews,
    subscriptionInvoices,
  } = overview;
  const withinTermBills = Math.max(0, bills.outstanding - bills.overdue);

  return (
    <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
      <StatCard
        label="Người dùng"
        value={formatCount(users.total)}
        hint="Tài khoản trên hệ thống"
        icon={<Users />}
        tone="accent"
        footer={
          <div className="space-y-2">
            <CompositionBar
              label={`${formatCount(users.active)} đang hoạt động, ${formatCount(users.locked)} bị khoá trên ${formatCount(users.total)} tài khoản`}
              segments={[
                { value: users.active, className: "bg-finance-received" },
                { value: users.locked, className: "bg-finance-overdue" },
              ]}
              total={users.total}
            />
            <CompositionLegend
              items={[
                {
                  label: "Đang hoạt động",
                  value: users.active,
                  dotClassName: "bg-finance-received",
                },
                {
                  label: "Bị khoá",
                  value: users.locked,
                  dotClassName: "bg-finance-overdue",
                },
              ]}
            />
          </div>
        }
      />

      <StatCard
        label="Chủ trọ"
        value={formatCount(landlords.pendingApplications)}
        hint="Hồ sơ chờ KYC"
        icon={<ClipboardCheck />}
        tone={landlords.pendingApplications > 0 ? "warning" : "info"}
        footer={
          <div className="space-y-2">
            <CompositionBar
              label={`${formatCount(landlords.approved)} chủ trọ đã duyệt, ${formatCount(landlords.suspended)} tạm khoá`}
              segments={[
                { value: landlords.approved, className: "bg-finance-received" },
                { value: landlords.suspended, className: "bg-finance-overdue" },
              ]}
            />
            <CompositionLegend
              items={[
                {
                  label: "Đã duyệt",
                  value: landlords.approved,
                  dotClassName: "bg-finance-received",
                },
                {
                  label: "Tạm khoá",
                  value: landlords.suspended,
                  dotClassName: "bg-finance-overdue",
                },
              ]}
            />
          </div>
        }
      />

      <StatCard
        label="Nhà"
        value={formatCount(houses.pendingReview)}
        hint={`Trên tổng ${formatCount(houses.total)} nhà`}
        icon={<Building2 />}
        tone={houses.pendingReview > 0 ? "warning" : "accent"}
        footer={
          <div className="space-y-2">
            <CompositionBar
              label={`${formatCount(houses.published)} nhà đã đăng, ${formatCount(houses.pendingReview)} nhà chờ duyệt trên ${formatCount(houses.total)} nhà`}
              segments={[
                { value: houses.published, className: "bg-finance-received" },
                { value: houses.pendingReview, className: "bg-finance-outstanding" },
              ]}
              total={houses.total}
            />
            <CompositionLegend
              items={[
                {
                  label: "Đã đăng",
                  value: houses.published,
                  dotClassName: "bg-finance-received",
                },
                {
                  label: "Chờ duyệt",
                  value: houses.pendingReview,
                  dotClassName: "bg-finance-outstanding",
                },
              ]}
            />
          </div>
        }
      />

      <StatCard
        label="Tin đăng"
        value={formatCount(listings.pendingReview)}
        hint="Tin đăng chờ duyệt"
        icon={<LayoutList />}
        tone={listings.pendingReview > 0 ? "warning" : "info"}
        footer={
          <div className="space-y-2">
            <CompositionBar
              label={`${formatCount(listings.published)} tin đăng đã đăng, ${formatCount(listings.pendingReview)} tin đăng chờ duyệt`}
              segments={[
                { value: listings.published, className: "bg-finance-received" },
                {
                  value: listings.pendingReview,
                  className: "bg-finance-outstanding",
                },
              ]}
            />
            <CompositionLegend
              items={[
                {
                  label: "Đã đăng",
                  value: listings.published,
                  dotClassName: "bg-finance-received",
                },
                {
                  label: "Chờ duyệt",
                  value: listings.pendingReview,
                  dotClassName: "bg-finance-outstanding",
                },
              ]}
            />
          </div>
        }
      />

      <StatCard
        label="Hợp đồng"
        value={formatCount(contracts.active)}
        hint="Hợp đồng đang hiệu lực"
        icon={<FileSignature />}
        tone={contracts.active > 0 ? "success" : "default"}
      />

      <StatCard
        label="Hoá đơn"
        value={formatCount(bills.outstanding)}
        hint="Hoá đơn còn tồn"
        icon={<ReceiptText />}
        tone={
          bills.overdue > 0
            ? "danger"
            : bills.outstanding > 0
              ? "warning"
              : "default"
        }
        footer={
          <div className="space-y-2">
            <CompositionBar
              label={`${formatCount(bills.overdue)} hoá đơn quá hạn, ${formatCount(withinTermBills)} hoá đơn trong hạn trên ${formatCount(bills.outstanding)} hoá đơn còn tồn`}
              segments={[
                { value: bills.overdue, className: "bg-finance-overdue" },
                {
                  value: withinTermBills,
                  className: "bg-finance-outstanding",
                },
              ]}
              total={bills.outstanding}
            />
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <CompositionLegend
                items={[
                  {
                    label: "Quá hạn",
                    value: bills.overdue,
                    dotClassName: "bg-finance-overdue",
                  },
                  {
                    label: "Trong hạn",
                    value: withinTermBills,
                    dotClassName: "bg-finance-outstanding",
                  },
                ]}
              />
              <span className="ml-auto inline-flex items-center gap-1.5 whitespace-nowrap">
                Còn tồn
                <MoneyText
                  value={bills.outstandingAmount}
                  className="font-semibold text-foreground"
                />
              </span>
            </div>
          </div>
        }
      />

      <StatCard
        label="Báo cáo"
        value={formatCount(reports.pending)}
        hint="Báo cáo chờ xử lý"
        icon={<Flag />}
        tone={reports.pending > 0 ? "warning" : "default"}
      />

      <StatCard
        label="Đánh giá"
        value={formatCount(reviews.visible)}
        hint="Đánh giá đang hiển thị"
        icon={<Star />}
        tone={reviews.visible > 0 ? "info" : "default"}
      />

      <StatCard
        label="Phí quản lý"
        value={formatCount(subscriptionInvoices.outstanding)}
        hint="Hoá đơn phí còn tồn"
        icon={<Wallet />}
        tone={subscriptionInvoices.outstanding > 0 ? "warning" : "default"}
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>Còn phải thu</span>
            <MoneyText
              value={subscriptionInvoices.outstandingAmount}
              className="text-sm font-semibold text-foreground"
            />
          </div>
        }
      />
    </div>
  );
}
