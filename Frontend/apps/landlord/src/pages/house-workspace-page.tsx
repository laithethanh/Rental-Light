import { propertyTypeLabel } from "@repo/formatters";
import { useQuery } from "@tanstack/react-query";
import { StatusBadge, Tabs, Button } from "@repo/ui";
import type { HouseListingStatus } from "@repo/types";
import {
  AlertTriangle,
  DoorOpen,
  Image as ImageIcon,
  LayoutDashboard,
  Settings2,
  Sparkles,
  Wrench,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { AssetsTab } from "../components/houses/assets-tab";
import { ImagesTab } from "../components/houses/images-tab";
import { OverviewTab } from "../components/houses/overview-tab";
import { RoomsTab } from "../components/houses/rooms-tab";
import { ServicesTab } from "../components/houses/services-tab";
import { SettingsTab } from "../components/houses/settings-tab";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { SubscriptionAlert } from "../components/subscription/subscription-alert";
import { useHouseSubscription } from "../hooks/use-house-subscription";
import { useLandlordProfile } from "../hooks/use-landlord-profile";
import { usePermissions } from "@repo/ui/vite";
import { formatHouseLocation } from "../lib/format";
import {
  clearHouseReReviewNotice,
  markHouseNeedsReReview,
  useHouseReReviewNotice,
} from "../lib/house-review-notice";
import { landlordPropertyApi } from "../lib/landlord-property-api";
import { PERMISSION_CODES } from "@repo/types";
import { queryKeys } from "../lib/query-keys";

export type HouseTabValue =
  | "overview"
  | "rooms"
  | "services"
  | "assets"
  | "images"
  | "settings";

const TAB_VALUES: readonly HouseTabValue[] = [
  "overview",
  "rooms",
  "services",
  "assets",
  "images",
  "settings",
];

const isTabValue = (value: string | null): value is HouseTabValue =>
  value !== null && (TAB_VALUES as readonly string[]).includes(value);

export function HouseWorkspacePage() {
  const params = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const permissions = usePermissions();

  const houseId = Number(params.houseId);
  const validHouseId = Number.isInteger(houseId) && houseId > 0;

  const houseQuery = useQuery({
    queryKey: queryKeys.house(houseId),
    queryFn: () => landlordPropertyApi.getHouse(houseId),
    enabled: validHouseId,
    staleTime: 20_000,
  });

  const subscription = useHouseSubscription(validHouseId ? houseId : null);
  const { kycStatus } = useLandlordProfile();

  const tabParam = searchParams.get("tab");
  const tab: HouseTabValue = useMemo(() => {
    if (isTabValue(tabParam)) return tabParam;
    if (isTabValue(params.section ?? null)) return params.section as HouseTabValue;
    return "overview";
  }, [tabParam, params.section]);

  const setTab = (next: HouseTabValue) => {
    const updated = new URLSearchParams(searchParams);
    updated.delete("tab");
    const search = updated.toString();
    const pathname =
      next === "overview" ? `/houses/${houseId}` : `/houses/${houseId}/${next}`;
    navigate(
      {
        pathname,
        search: search === "" ? "" : `?${search}`,
      },
    );
  };

  const houseData = houseQuery.data?.house;
  const noticeHouseId = useHouseReReviewNotice();
  const previousHouseRef = useRef<{
    houseId: number;
    listingStatus: HouseListingStatus;
  } | null>(null);

  useEffect(() => {
    if (houseData === undefined) return;
    const previous = previousHouseRef.current;
    if (
      previous !== null &&
      previous.houseId === houseData.id &&
      previous.listingStatus === "published" &&
      houseData.listingStatus === "draft"
    ) {
      markHouseNeedsReReview(houseData.id);
    }
    previousHouseRef.current = {
      houseId: houseData.id,
      listingStatus: houseData.listingStatus,
    };
  }, [houseData]);

  useEffect(() => {
    if (houseData === undefined) return;
    if (
      houseData.listingStatus !== "draft" &&
      noticeHouseId === houseData.id
    ) {
      clearHouseReReviewNotice();
    }
  }, [houseData, noticeHouseId]);

  if (!validHouseId) {
    return <Navigate to="/houses" replace />;
  }

  if (houseQuery.isLoading) {
    return <PageSkeleton showMetrics />;
  }

  if (houseQuery.isError || houseQuery.data === undefined) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Nhà trọ"
          breadcrumbs={[
            { label: "Nhà trọ", to: "/houses" },
            { label: "Không tìm thấy" },
          ]}
        />
        <ErrorBlock
          error={houseQuery.error}
          title="Không tải được thông tin nhà"
          onRetry={() => void houseQuery.refetch()}
          retrying={houseQuery.isFetching}
        />
      </div>
    );
  }

  const { house, summary } = houseQuery.data;
  const locked = subscription.locked;
  const canManageHouse = permissions.has(PERMISSION_CODES.HOUSE_UPDATE);
  const canManageRoom = permissions.has(PERMISSION_CODES.ROOM_MANAGE);
  const canManageService = permissions.has(PERMISSION_CODES.SERVICE_MANAGE);
  const showReReviewNotice =
    noticeHouseId === house.id && house.listingStatus === "draft";

  const tabs = [
    {
      value: "overview",
      label: "Tổng quan",
      icon: <LayoutDashboard strokeWidth={1.8} aria-hidden />,
    },
    {
      value: "rooms",
      label: "Phòng",
      count: summary.roomsCount,
      icon: <DoorOpen strokeWidth={1.8} aria-hidden />,
    },
    {
      value: "services",
      label: "Dịch vụ",
      count: summary.servicesCount,
      icon: <Sparkles strokeWidth={1.8} aria-hidden />,
    },
    {
      value: "assets",
      label: "Tài sản",
      icon: <Wrench strokeWidth={1.8} aria-hidden />,
    },
    {
      value: "images",
      label: "Ảnh",
      icon: <ImageIcon strokeWidth={1.8} aria-hidden />,
    },
    {
      value: "settings",
      label: "Cài đặt",
      icon: <Settings2 strokeWidth={1.8} aria-hidden />,
    },
  ] as const;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: "Nhà trọ", to: "/houses" },
          { label: house.name },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="truncate">{house.name}</span>
            <StatusBadge domain="listing" status={house.listingStatus} />
          </span>
        }
        description={`${propertyTypeLabel(house.propertyType)} · ${formatHouseLocation(house)}`}
      />

      {showReReviewNotice ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-col gap-3 rounded-2xl border border-status-red-fg/25 bg-status-red-bg/45 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4"
        >
          <div className="flex items-start gap-3">
            <span
              className="grid size-9 shrink-0 place-items-center rounded-xl bg-status-red-bg text-status-red-fg"
              aria-hidden
            >
              <AlertTriangle className="size-[18px]" strokeWidth={1.9} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-status-red-fg">
                Nhà cần được gửi duyệt lại
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-status-red-fg/90">
                Thông tin nhà đã thay đổi nên nhà được chuyển về bản nháp và tạm
                ẩn khỏi chợ thuê. Vui lòng gửi duyệt lại để hiển thị công khai.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              className="bg-status-red-fg text-status-red-bg hover:bg-status-red-fg/90"
              onClick={() => setTab("overview")}
            >
              Đi tới gửi duyệt lại
            </Button>
            <button
              type="button"
              aria-label="Đóng thông báo"
              onClick={clearHouseReReviewNotice}
              className="inline-flex size-8 items-center justify-center rounded-lg text-status-red-fg transition-colors hover:bg-status-red-fg/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <X className="size-4" strokeWidth={2} aria-hidden />
            </button>
          </div>
        </div>
      ) : null}

      {subscription.subscription !== undefined &&
      (subscription.subscription.status === "locked" ||
        subscription.subscription.status === "warning") ? (
        <SubscriptionAlert
          subscriptions={[subscription.subscription]}
          houses={[{ id: house.id, name: house.name }]}
        />
      ) : null}

      <Tabs
        items={[...tabs]}
        value={tab}
        onValueChange={(next) => {
          if (isTabValue(next)) setTab(next);
        }}
        variant="underline"
        ariaLabel="Khu vực quản lý nhà"
      />

      <div className="pt-1">
        {tab === "overview" ? (
          <OverviewTab
            house={house}
            images={houseQuery.data.images}
            summary={summary}
            subscription={subscription.subscription}
            subscriptionLocked={locked}
            kycStatus={kycStatus}
            onNavigate={setTab}
            canManageHouse={canManageHouse}
          />
        ) : tab === "rooms" ? (
          <RoomsTab
            houseId={house.id}
            roomCount={summary.roomsCount}
            canManage={canManageRoom}
            locked={locked}
          />
        ) : tab === "services" ? (
          <ServicesTab
            houseId={house.id}
            locked={locked}
            canManage={canManageService}
          />
        ) : tab === "assets" ? (
          <AssetsTab
            houseId={house.id}
            locked={locked}
            canManage={canManageRoom}
          />
        ) : tab === "images" ? (
          <ImagesTab houseId={house.id} locked={locked} canManage={canManageHouse} />
        ) : (
          <SettingsTab
            house={house}
            subscription={subscription.subscription}
            locked={locked}
            canManage={canManageHouse}
          />
        )}
      </div>
    </div>
  );
}
