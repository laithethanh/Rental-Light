import { SegmentedControl } from "@repo/ui";
import type { House } from "@repo/types";
import {
  CheckCircle2,
  ChevronRight,
  CreditCard,
  HandCoins,
  Inbox,
  ReceiptText,
  Sparkles,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { cn } from "../../lib/cn";
import type {
  DashboardAggregate,
  DashboardTask,
  DashboardTaskKind,
} from "../../lib/dashboard";
import { formatCount } from "../../lib/format";
import { LoadingBlock } from "../ui/states";
import { MoneyText } from "../ui/money-text";

const TASK_META: Record<
  DashboardTaskKind,
  { icon: LucideIcon; accent: string; label: string }
> = {
  rental_request: {
    icon: Inbox,
    accent: "bg-status-indigo-bg text-status-indigo-fg",
    label: "Yêu cầu",
  },
  payment: {
    icon: CreditCard,
    accent: "bg-status-green-bg text-status-green-fg",
    label: "Thanh toán",
  },
  maintenance: {
    icon: Wrench,
    accent: "bg-status-yellow-bg text-status-yellow-fg",
    label: "Sự cố",
  },
  bill: {
    icon: ReceiptText,
    accent: "bg-status-red-bg text-status-red-fg",
    label: "Hóa đơn",
  },
  deposit: {
    icon: HandCoins,
    accent: "bg-status-indigo-bg text-status-indigo-fg",
    label: "Tiền cọc",
  },
  subscription: {
    icon: Sparkles,
    accent: "bg-status-indigo-bg text-status-indigo-fg",
    label: "Gói quản lý",
  },
};

type HouseFilter = "all" | number;

const MAX_VISIBLE_TASKS = 8;

const URGENCY_GROUPS = [
  { label: "Quá hạn / khẩn cấp", maxPriority: 15 },
  { label: "Hôm nay", maxPriority: 30 },
  { label: "Sắp tới", maxPriority: Number.POSITIVE_INFINITY },
] as const;

function TaskRow({ task }: { task: DashboardTask }) {
  const meta = TASK_META[task.kind];
  const Icon = meta.icon;

  return (
    <Link
      to={task.to}
      className="group flex items-start gap-3 rounded-xl border border-transparent px-2.5 py-3 transition-colors outline-none hover:border-border hover:bg-muted/45 focus-visible:ring-2 focus-visible:ring-ring sm:px-3"
    >
      <span
        className={cn(
          "mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl [&_svg]:size-[17px]",
          meta.accent,
        )}
        aria-hidden
      >
        <Icon strokeWidth={1.9} />
      </span>

      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-semibold text-foreground">
            {task.title}
          </span>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {meta.label}
          </span>
          {task.houseName !== null ? (
            <span className="truncate text-[10px] text-muted-foreground">
              {task.houseName}
            </span>
          ) : null}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {task.description}
        </span>
        <span className="mt-1 block text-[11px] text-muted-foreground/80">
          {task.meta}
        </span>
      </span>

      {task.amount !== null ? (
        <MoneyText
          value={task.amount}
          withSymbol={false}
          className="mt-0.5 hidden shrink-0 text-sm font-semibold tabular-nums sm:inline"
          tone={task.kind === "bill" ? "overdue" : "default"}
        />
      ) : null}

      <ChevronRight
        className="mt-2 size-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
        strokeWidth={1.8}
        aria-hidden
      />
    </Link>
  );
}

export interface DashboardTasksProps {
  aggregate: DashboardAggregate;
  houses: readonly House[];
  loading: boolean;
}

export function DashboardTasks({
  aggregate,
  houses,
  loading,
}: DashboardTasksProps) {
  const [filter, setFilter] = useState<HouseFilter>("all");

  const houseOptions = useMemo(() => {
    const withTasks = new Set(
      aggregate.tasks
        .map((task) => task.houseId)
        .filter((houseId): houseId is number => houseId !== null),
    );

    return houses.filter((house) => withTasks.has(house.id));
  }, [aggregate.tasks, houses]);

  const counts = useMemo(() => {
    const map = new Map<number, number>();
    for (const task of aggregate.tasks) {
      if (task.houseId === null) continue;
      map.set(task.houseId, (map.get(task.houseId) ?? 0) + 1);
    }
    return map;
  }, [aggregate.tasks]);

  const activeFilter: HouseFilter =
    filter === "all" || counts.has(filter) ? filter : "all";

  const visibleTasks = useMemo(() => {
    const filtered =
      activeFilter === "all"
        ? aggregate.tasks
        : aggregate.tasks.filter((task) => task.houseId === activeFilter);

    return filtered.slice(0, MAX_VISIBLE_TASKS);
  }, [activeFilter, aggregate.tasks]);

  const taskGroups = useMemo(
    () =>
      URGENCY_GROUPS.map((group, index) => {
        const previousMax =
          URGENCY_GROUPS[index - 1]?.maxPriority ?? Number.NEGATIVE_INFINITY;

        return {
          ...group,
          tasks: visibleTasks.filter(
            (task) =>
              task.priority <= group.maxPriority &&
              task.priority > previousMax,
          ),
        };
      }).filter((group) => group.tasks.length > 0),
    [visibleTasks],
  );

  const filteredTaskCount =
    activeFilter === "all"
      ? aggregate.tasks.length
      : (counts.get(activeFilter) ?? 0);
  const hiddenTaskCount = Math.max(
    0,
    filteredTaskCount - visibleTasks.length,
  );

  const filters = [
    { value: "all", label: `Tất cả ${aggregate.tasks.length}` },
    ...houseOptions.map((house) => ({
      value: String(house.id),
      label: `${house.name} ${counts.get(house.id) ?? 0}`,
    })),
  ];

  return (
    <section
      id="dashboard-tasks"
      className="surface-panel flex min-w-0 scroll-mt-20 flex-col overflow-hidden"
    >
      <div className="border-b border-border px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-foreground">
                Việc cần xử lý
              </h2>
              {aggregate.tasks.length > 0 ? (
                <span className="rounded-full bg-finance-overdue/10 px-2 py-0.5 text-xs font-semibold text-finance-overdue tabular-nums">
                  {formatCount(aggregate.tasks.length)}
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Ưu tiên theo mức độ khẩn cấp và thời hạn
            </p>
          </div>
        </div>

        {filters.length > 1 ? (
          <SegmentedControl
            items={filters}
            value={
              activeFilter === "all" ? "all" : String(activeFilter)
            }
            onValueChange={(value) =>
              setFilter(value === "all" ? "all" : Number(value))
            }
            size="sm"
            className="mt-3 max-w-full"
            ariaLabel="Lọc việc cần xử lý theo nhà"
          />
        ) : null}
      </div>

      <div className="min-h-0 flex-1 px-2 py-2 sm:px-3">
        {loading ? (
          <LoadingBlock
            variant="list"
            rows={4}
            label="Đang tải việc cần xử lý..."
          />
        ) : visibleTasks.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-finance-received/10 text-finance-received">
              <CheckCircle2 className="size-6" strokeWidth={1.8} aria-hidden />
            </span>
            <h3 className="mt-3 text-sm font-semibold text-foreground">
              {aggregate.tasks.length === 0
                ? aggregate.taskFailedHouses > 0
                  ? "Chưa tải đủ việc cần xử lý"
                  : "Hôm nay bạn đã xử lý xong!"
                : "Không có việc trong nhà này"}
            </h3>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted-foreground">
              {aggregate.tasks.length === 0
                ? aggregate.taskFailedHouses > 0
                  ? "Một số nhà chưa tải được dữ liệu. Thử làm mới để kiểm tra lại."
                  : "Hóa đơn, cọc và yêu cầu thuê mới sẽ xuất hiện tại đây."
                : "Chọn nhà khác hoặc quay lại khi có cập nhật mới."}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {taskGroups.map((group) => (
              <div key={group.label}>
                <p className="flex items-center gap-2 px-2.5 pt-1 pb-0.5 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase sm:px-3">
                  {group.label}
                  <span className="rounded-full bg-muted px-1.5 text-[10px] text-muted-foreground tabular-nums">
                    {group.tasks.length}
                  </span>
                </p>
                <div className="divide-y divide-border/70">
                  {group.tasks.map((task) => (
                    <TaskRow key={task.id} task={task} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {!loading && hiddenTaskCount > 0 ? (
        <p className="border-t border-border px-4 py-2 text-[11px] leading-relaxed text-muted-foreground">
          Còn {formatCount(hiddenTaskCount)} việc khác. Dùng bộ lọc theo nhà
          hoặc mở từng mục để xem đầy đủ.
        </p>
      ) : null}

      {aggregate.taskFailedHouses > 0 ? (
        <p className="border-t border-border bg-status-yellow-bg/40 px-4 py-2 text-[11px] leading-relaxed text-status-yellow-fg">
          Một số nhà chưa tải được dữ liệu nên danh sách có thể chưa đầy đủ.
        </p>
      ) : null}
    </section>
  );
}
