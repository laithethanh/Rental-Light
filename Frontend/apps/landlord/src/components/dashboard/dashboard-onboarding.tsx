import type { LandlordKycStatus } from "@repo/types";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  FileText,
  Sparkles,
} from "lucide-react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";

const STEPS = [
  {
    icon: BadgeCheck,
    title: "Hoàn tất hồ sơ & KYC",
    description:
      "Xác minh danh tính để mở khóa đầy đủ tính năng đăng tin và quản lý nhà.",
    to: "/profile",
    action: "Hoàn tất hồ sơ",
  },
  {
    icon: Building2,
    title: "Tạo nhà & phòng",
    description:
      "Thêm nhà trọ đầu tiên, khai báo số phòng và giá thuê để bắt đầu vận hành.",
    to: "/houses?action=create",
    action: "Tạo nhà đầu tiên",
  },
  {
    icon: FileText,
    title: "Thêm dịch vụ & hợp đồng",
    description:
      "Cấu hình điện, nước, dịch vụ và tạo hợp đồng cho khách thuê.",
    to: "/houses",
    action: "Quản lý nhà",
  },
] as const;

export function DashboardOnboarding({
  kycStatus,
}: {
  kycStatus: LandlordKycStatus | null;
}) {
  const kycDone = kycStatus === "approved";

  return (
    <section className="surface-panel relative overflow-hidden p-5 sm:p-7">
      <div
        className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-primary/10 blur-3xl"
        aria-hidden
      />

      <div className="relative flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-md">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
            <Sparkles className="size-3.5" strokeWidth={2} aria-hidden />
            Bắt đầu quản lý
          </span>
          <h2 className="mt-3 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Đưa nhà trọ đầu tiên lên hệ thống
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Hoàn thành 3 bước dưới đây để theo dõi phòng, hợp đồng, hóa đơn và
            dòng tiền ngay trên một bảng điều khiển.
          </p>

          <Link
            to={kycDone ? "/houses?action=create" : "/profile"}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors outline-none hover:bg-primary-hover focus-visible:ring-2 focus-visible:ring-ring"
          >
            {kycDone ? "Tạo nhà đầu tiên" : "Hoàn tất hồ sơ"}
            <ArrowRight className="size-4" strokeWidth={2} aria-hidden />
          </Link>
        </div>

        <ol className="grid gap-3 sm:grid-cols-3 lg:max-w-2xl lg:flex-1">
          {STEPS.map((step, index) => {
            const Icon = step.icon;
            const done = index === 0 && kycDone;

            return (
              <li
                key={step.title}
                className={cn(
                  "rounded-2xl border p-3.5",
                  done
                    ? "border-finance-received/30 bg-finance-received/5"
                    : "border-border bg-muted/25",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "grid size-9 place-items-center rounded-xl [&_svg]:size-[17px]",
                      done
                        ? "bg-finance-received/15 text-finance-received"
                        : "bg-card text-muted-foreground ring-1 ring-border",
                    )}
                    aria-hidden
                  >
                    <Icon strokeWidth={1.9} />
                  </span>
                  <span
                    className={cn(
                      "grid size-6 place-items-center rounded-full text-[11px] font-bold",
                      done
                        ? "bg-finance-received text-white"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {done ? (
                      <Check className="size-3.5" strokeWidth={3} aria-hidden />
                    ) : (
                      index + 1
                    )}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-semibold text-foreground">
                  {step.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {step.description}
                </p>
                <Link
                  to={step.to}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                >
                  {step.action}
                  <ArrowRight className="size-3" strokeWidth={2} aria-hidden />
                </Link>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
