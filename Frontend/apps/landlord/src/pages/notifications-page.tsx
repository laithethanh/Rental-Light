import { Button, EmptyState, SegmentedControl, Tabs } from "@repo/ui";
import type { NotificationItem, NotificationType } from "@repo/types";
import { NOTIFICATION_TYPES } from "@repo/types";
import dayjs from "dayjs";
import {
  BellOff,
  CheckCheck,
  Inbox,
  RefreshCw,
} from "lucide-react";
import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { NotificationRow } from "../components/notifications/notification-row";
import { ErrorBlock, LoadingBlock } from "../components/ui/states";
import { PageHeader } from "../components/ui/page-header";
import {
  useNotificationFeed,
  useNotificationMutations,
  useUnreadNotificationCount,
} from "../hooks/use-notifications";
import { useHouseContext } from "../lib/house-context";
import {
  NOTIFICATION_TYPE_META,
  resolveNotificationHref,
} from "../lib/notifications";
import { formatDateValue } from "../lib/format";

type ReadFilter = "all" | "unread" | "read";

const READ_TABS: readonly { value: ReadFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "unread", label: "Chưa đọc" },
  { value: "read", label: "Đã đọc" },
];

const LANDLORD_NOTIFICATION_TYPES = NOTIFICATION_TYPES.filter(
  (type) => type !== "payout",
);

const isReadFilter = (value: string | null): value is ReadFilter =>
  value === "all" || value === "unread" || value === "read";

const isNotificationType = (
  value: string | null,
): value is NotificationType =>
  value !== null &&
  (LANDLORD_NOTIFICATION_TYPES as readonly string[]).includes(value);

const dayLabel = (value: string): string => {
  const date = dayjs(value);
  if (date.isSame(dayjs(), "day")) return "Hôm nay";
  if (date.isSame(dayjs().subtract(1, "day"), "day")) return "Hôm qua";
  return formatDateValue(value);
};

const groupByDay = (
  items: NotificationItem[],
): Array<{ key: string; label: string; items: NotificationItem[] }> => {
  const groups = new Map<string, NotificationItem[]>();

  for (const item of items) {
    const key = dayjs(item.createdAt).format("YYYY-MM-DD");
    const existing = groups.get(key);
    if (existing === undefined) {
      groups.set(key, [item]);
    } else {
      existing.push(item);
    }
  }

  return [...groups.entries()].map(([key, groupItems]) => ({
    key,
    label: dayLabel(groupItems[0]?.createdAt ?? key),
    items: groupItems,
  }));
};

export function NotificationsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { selectedHouseId } = useHouseContext();
  const unread = useUnreadNotificationCount();
  const { markRead, markAllRead } = useNotificationMutations();

  const rawFilter = searchParams.get("filter");
  const readFilter: ReadFilter = isReadFilter(rawFilter) ? rawFilter : "all";
  const rawType = searchParams.get("type");
  const typeFilter = isNotificationType(rawType) ? rawType : undefined;

  const feed = useNotificationFeed({
    isRead:
      readFilter === "unread"
        ? false
        : readFilter === "read"
          ? true
          : undefined,
    type: typeFilter,
  });

  const groups = useMemo(() => groupByDay(feed.items), [feed.items]);

  const updateParam = (key: "filter" | "type", value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === "all") {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const handleSelect = (item: NotificationItem) => {
    if (!item.isRead) {
      markRead.mutate(item.id);
    }
    navigate(resolveNotificationHref(item, selectedHouseId));
  };

  const typeItems = [
    { value: "all", label: "Mọi loại" },
    ...LANDLORD_NOTIFICATION_TYPES.map((type) => ({
      value: type,
      label: NOTIFICATION_TYPE_META[type].label,
    })),
  ];

  const emptyCopy =
    readFilter === "unread"
      ? {
          title: "Bạn đã đọc hết thông báo",
          description: "Không còn thông báo chưa đọc trong bộ lọc hiện tại.",
        }
      : typeFilter !== undefined
        ? {
            title: `Không có thông báo ${NOTIFICATION_TYPE_META[typeFilter].label.toLowerCase()}`,
            description: "Thử chọn loại khác hoặc xem tất cả thông báo.",
          }
        : {
            title: "Chưa có thông báo",
            description:
              "Cập nhật về hóa đơn, tiền cọc, hợp đồng và yêu cầu thuê sẽ xuất hiện tại đây.",
          };

  return (
    <div className="space-y-4 sm:space-y-5">
      <PageHeader
        title="Thông báo"
        description="Theo dõi cập nhật về hóa đơn, tiền cọc, hợp đồng và yêu cầu thuê."
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => feed.refetch()}
              loading={feed.isFetching && !feed.isFetchingNextPage}
              leftIcon={
                feed.isFetching && !feed.isFetchingNextPage ? undefined : (
                  <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
                )
              }
            >
              Làm mới
            </Button>
            <Button
              size="sm"
              disabled={unread.unreadCount === 0 || markAllRead.isPending}
              loading={markAllRead.isPending}
              onClick={() => markAllRead.mutate()}
              leftIcon={
                markAllRead.isPending ? undefined : (
                  <CheckCheck className="size-3.5" strokeWidth={1.9} aria-hidden />
                )
              }
            >
              Đọc tất cả
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs
          items={READ_TABS.map((tab) => ({
            value: tab.value,
            label: tab.label,
            count:
              tab.value === "unread" && unread.unreadCount > 0
                ? unread.unreadCount
                : undefined,
          }))}
          value={readFilter}
          onValueChange={(value) => updateParam("filter", value)}
          variant="underline"
          ariaLabel="Lọc thông báo theo trạng thái đọc"
          className="min-w-0 flex-1"
        />

        <SegmentedControl
          items={typeItems}
          value={typeFilter ?? "all"}
          onValueChange={(value) => updateParam("type", value)}
          size="sm"
          ariaLabel="Lọc thông báo theo loại"
          className="lg:max-w-[55%]"
        />
      </div>

      {feed.isPending ? (
        <LoadingBlock
          variant="list"
          rows={5}
          label="Đang tải thông báo..."
        />
      ) : feed.isError && feed.items.length === 0 ? (
        <ErrorBlock
          title="Không thể tải thông báo"
          error={feed.error}
          onRetry={() => feed.refetch()}
          retrying={feed.isFetching}
        />
      ) : feed.items.length === 0 ? (
        <EmptyState
          icon={<BellOff className="size-5" strokeWidth={1.8} aria-hidden />}
          title={emptyCopy.title}
          description={emptyCopy.description}
          action={
            readFilter !== "all" || typeFilter !== undefined ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const next = new URLSearchParams();
                  setSearchParams(next, { replace: true });
                }}
              >
                Xem tất cả thông báo
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {groups.map((group) => (
            <section key={group.key}>
              <div className="mb-2 flex items-center gap-2 px-1">
                <h2 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                  {group.label}
                </h2>
                <span className="h-px flex-1 bg-border" aria-hidden />
                <span className="text-[10px] text-muted-foreground tabular-nums">
                  {group.items.length}
                </span>
              </div>

              <div className="surface-panel overflow-hidden p-1.5">
                <div className="divide-y divide-border/60">
                  {group.items.map((item) => (
                    <NotificationRow
                      key={item.id}
                      item={item}
                      onSelect={handleSelect}
                    />
                  ))}
                </div>
              </div>
            </section>
          ))}

          <div className="flex justify-center pt-1">
            {feed.hasNextPage ? (
              <Button
                variant="outline"
                size="sm"
                loading={feed.isFetchingNextPage}
                onClick={() => feed.fetchNextPage()}
                leftIcon={
                  feed.isFetchingNextPage ? undefined : (
                    <Inbox className="size-3.5" strokeWidth={1.9} aria-hidden />
                  )
                }
              >
                Tải thêm thông báo
              </Button>
            ) : (
              <p className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                Bạn đã xem hết thông báo
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
