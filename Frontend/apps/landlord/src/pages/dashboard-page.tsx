import { Button } from "@repo/ui";
import { useSession } from "@repo/ui/vite";
import {
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  DoorOpen,
  ListChecks,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { DashboardAlerts } from "../components/dashboard/dashboard-alerts";
import { DashboardKpis } from "../components/dashboard/dashboard-kpis";
import { DashboardOnboarding } from "../components/dashboard/dashboard-onboarding";
import { DashboardTasks } from "../components/dashboard/dashboard-tasks";
import { HousePortfolio } from "../components/dashboard/house-portfolio";
import { QuickLinks } from "../components/dashboard/quick-links";
import { RevenueChart } from "../components/dashboard/revenue-chart";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { useDashboardData } from "../hooks/use-dashboard";
import { useLandlordProfile } from "../hooks/use-landlord-profile";
import { cn } from "../lib/cn";
import { formatCount } from "../lib/format";

const greetingFor = (hour: number): string => {
  if (hour < 12) return "Chào buổi sáng";
  if (hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
};

const firstNameOf = (fullName: string | undefined): string => {
  const trimmed = fullName?.trim();
  if (trimmed === undefined || trimmed === "") return "chủ trọ";
  const parts = trimmed.split(/\s+/);
  return parts[parts.length - 1] ?? trimmed;
};

const todayLabel = (date: Date): string =>
  new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);

function DashboardHero({
  houseCount,
  roomCount,
  taskCount,
  taskDataIncomplete,
  unreadCount,
  isFetching,
  onRefresh,
}: {
  houseCount: number;
  roomCount: number | null;
  taskCount: number;
  taskDataIncomplete: boolean;
  unreadCount: number;
  isFetching: boolean;
  onRefresh: () => void;
}) {
  const session = useSession();
  const [now] = useState(() => new Date());
  const greeting = greetingFor(now.getHours());

  return (
    <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#142a55] via-[#0f2144] to-[#09162f] text-white shadow-[0_24px_60px_-32px_rgba(9,22,47,0.85)]">
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.18]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.18) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage: "radial-gradient(ellipse at 70% 30%, black, transparent 70%)",
        }}
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-[#2f6bf0]/35 blur-3xl"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -bottom-28 left-1/3 size-64 rounded-full bg-[#22c55e]/15 blur-3xl"
        aria-hidden
      />

      <div className="relative flex flex-col gap-6 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between lg:p-7">
        <div className="min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/80 backdrop-blur-sm">
            <Sparkles className="size-3.5" strokeWidth={1.9} aria-hidden />
            Bảng điều khiển chủ trọ
          </span>

          <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
            {greeting},{" "}
            <span className="bg-gradient-to-r from-white via-white to-[#93c5fd] bg-clip-text text-transparent">
              {firstNameOf(session.user?.fullName)}
            </span>
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-white/65">
            {houseCount === 0
              ? "Thêm nhà đầu tiên để bắt đầu theo dõi phòng, hợp đồng và dòng tiền."
              : roomCount === null
                ? `Bạn đang quản lý ${formatCount(houseCount)} nhà. Một số dữ liệu phòng chưa tải được.${taskCount > 0 ? ` ${formatCount(taskCount)} việc đang chờ xử lý.` : ""}`
                : `Bạn đang quản lý ${formatCount(houseCount)} nhà với ${formatCount(roomCount)} phòng. ${taskCount > 0 ? `${formatCount(taskCount)} việc đang chờ xử lý.` : taskDataIncomplete ? "Một số việc chưa tải được." : "Mọi thứ đang trong tầm kiểm soát."}`}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <a
              href="#dashboard-tasks"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-[#0f2144] transition-colors hover:bg-white/90"
            >
              <ListChecks className="size-4" strokeWidth={2} aria-hidden />
              Việc cần xử lý
              {taskCount > 0 ? (
                <span className="rounded-full bg-[#0f2144]/10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                  {formatCount(taskCount)}
                </span>
              ) : null}
              <ArrowRight className="size-3.5" strokeWidth={2} aria-hidden />
            </a>
            <Link
              to="/notifications"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
            >
              <Bell className="size-3.5" strokeWidth={1.9} aria-hidden />
              Thông báo
              {unreadCount > 0 ? (
                <span className="rounded-full bg-[#fb7185] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              ) : null}
            </Link>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-3 lg:items-end">
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-white/70">
            <CalendarDays className="size-3.5" strokeWidth={1.8} aria-hidden />
            {todayLabel(now)}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            loading={isFetching}
            className="border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
            leftIcon={
              isFetching ? undefined : (
                <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
              )
            }
          >
            Làm mới
          </Button>
        </div>
      </div>

      <div className="relative grid grid-cols-3 divide-x divide-white/10 border-t border-white/10">
        {[
          { icon: Building2, label: "Nhà trọ", value: houseCount },
          { icon: DoorOpen, label: "Phòng", value: roomCount },
          { icon: ListChecks, label: "Việc chờ", value: taskCount },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              className="flex items-center gap-2.5 px-4 py-3 sm:px-5"
            >
              <span className="grid size-8 place-items-center rounded-lg bg-white/10 text-white/80">
                <Icon className="size-4" strokeWidth={1.9} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-base font-bold text-white tabular-nums">
                  {formatCount(item.value)}
                </span>
                <span className="block text-[10px] font-medium tracking-wide text-white/50 uppercase">
                  {item.label}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function DashboardPage() {
  const {
    houses,
    trackedHouses,
    selectedHouseId,
    snapshots,
    aggregate,
    subscriptions,
    subscriptionsError,
    housesError,
    unreadCount,
    isInitialLoading,
    snapshotsLoading,
    subscriptionsLoading,
    isFetching,
    refetchAll,
  } = useDashboardData();
  const { kycStatus } = useLandlordProfile();

  if (isInitialLoading) {
    return <PageSkeleton />;
  }

  if (housesError !== null && houses.length === 0) {
    return (
      <ErrorBlock
        title="Không thể tải danh sách nhà"
        error={housesError}
        onRetry={refetchAll}
        retrying={isFetching}
      />
    );
  }

  return (
    <div className={cn("space-y-5 sm:space-y-6")}>
      <DashboardHero
        houseCount={houses.length}
        roomCount={aggregate.rooms.known ? aggregate.rooms.total : null}
        taskCount={aggregate.tasks.length}
        taskDataIncomplete={aggregate.taskFailedHouses > 0}
        unreadCount={unreadCount}
        isFetching={isFetching}
        onRefresh={refetchAll}
      />

      {houses.length === 0 ? (
        <DashboardOnboarding kycStatus={kycStatus} />
      ) : (
        <>
          {subscriptionsError !== null ? (
            <p className="rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/40 px-3.5 py-2.5 text-xs text-status-yellow-fg">
              Không tải được trạng thái gói quản lý. Các cảnh báo và việc gia
              hạn có thể chưa đầy đủ.
            </p>
          ) : null}

          <DashboardAlerts
            aggregate={aggregate}
            houses={houses}
            kycStatus={kycStatus}
            subscriptions={subscriptions}
            selectedHouseId={selectedHouseId}
          />

          <DashboardKpis aggregate={aggregate} loading={snapshotsLoading} />

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px,1fr)]">
            <DashboardTasks
              aggregate={aggregate}
              houses={houses}
              loading={snapshotsLoading || subscriptionsLoading}
            />
            <div className="space-y-5">
              <RevenueChart
                revenue={aggregate.revenue}
                loading={snapshotsLoading}
                failedHouses={aggregate.revenueFailedHouses}
                incompleteHouses={aggregate.revenueIncompleteHouses}
              />
              <QuickLinks selectedHouseId={selectedHouseId} />
            </div>
          </div>

          <HousePortfolio
            houses={houses}
            trackedHouses={trackedHouses}
            snapshots={snapshots}
            aggregate={aggregate}
            loading={snapshotsLoading}
          />

          {houses.length > trackedHouses.length ? (
            <p className="text-center text-[11px] text-muted-foreground">
              Đang tổng hợp {trackedHouses.length}/{houses.length} nhà để giữ
              trang tải nhanh. Chọn từng nhà ở thanh trên để xem chi tiết.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}
