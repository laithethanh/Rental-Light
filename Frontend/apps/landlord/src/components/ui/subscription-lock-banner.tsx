import { Lock } from "lucide-react";
import { Link } from "react-router-dom";

export interface SubscriptionLockBannerProps {
  description?: string;
  className?: string;
}

export function SubscriptionLockBanner({
  description = "Gia hạn gói quản lý để tiếp tục cấu hình nhà, phòng, dịch vụ, ảnh và tạo hợp đồng mới.",
  className,
}: SubscriptionLockBannerProps) {
  return (
    <div
      className={
        className ??
        "flex flex-col gap-3 rounded-2xl border border-status-red-fg/25 bg-status-red-bg/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      }
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-status-red-bg text-status-red-fg">
          <Lock className="size-4" strokeWidth={2} aria-hidden />
        </span>
        <div>
          <p className="text-sm font-semibold text-status-red-fg">
            Gói quản lý đã bị khóa
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-status-red-fg/90">
            {description}
          </p>
        </div>
      </div>
      <Link
        to="/subscription"
        className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-status-red-fg px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90"
      >
        Xem gói & thanh toán
      </Link>
    </div>
  );
}
