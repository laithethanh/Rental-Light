import { useQuery } from "@tanstack/react-query";
import { StatusBadge, Tabs } from "@repo/ui";
import {
  DoorOpen,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  Settings2,
  Sparkles,
  Wrench,
} from "lucide-react";
import { useMemo } from "react";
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
import { useHouseSubscription } from "../hooks/use-house-subscription";
import { usePermissions } from "../hooks/use-permissions";
import { formatHouseLocation } from "../lib/format";
import { landlordPropertyApi } from "../lib/landlord-property-api";
import { PERMISSION_CODES } from "../lib/permissions";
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

  const tabParam = searchParams.get("tab");
  const tab: HouseTabValue = useMemo(() => {
    if (isTabValue(tabParam)) return tabParam;
    if (isTabValue(params.section ?? null)) return params.section as HouseTabValue;
    return "overview";
  }, [tabParam, params.section]);

  const setTab = (next: HouseTabValue) => {
    const updated = new URLSearchParams(searchParams);
    if (next === "overview") updated.delete("tab");
    else updated.set("tab", next);
    const search = updated.toString();
    navigate(
      {
        pathname: `/houses/${houseId}`,
        search: search === "" ? "" : `?${search}`,
      },
      { replace: true },
    );
  };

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
        description={formatHouseLocation(house)}
      />

      {locked ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-status-red-fg/25 bg-status-red-bg/60 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-status-red-bg text-status-red-fg">
              <Lock className="size-4" strokeWidth={2} aria-hidden />
            </span>
            <div>
              <p className="text-sm font-semibold text-status-red-fg">
                Gói quản lý đã bị khóa
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-status-red-fg/90">
                Gia hạn gói để tiếp tục thêm mới hoặc chỉnh sửa phòng, dịch vụ
                và ảnh của nhà này.
              </p>
            </div>
          </div>
          <a
            href="/subscription"
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-lg bg-status-red-fg px-3 text-xs font-semibold text-white transition-opacity hover:opacity-90"
          >
            Xem gói & thanh toán
          </a>
        </div>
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
            onNavigate={setTab}
            canManageHouse={canManageHouse}
          />
        ) : tab === "rooms" ? (
          <RoomsTab
            houseId={house.id}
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
