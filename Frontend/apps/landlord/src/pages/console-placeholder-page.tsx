import { Button, EmptyState, Skeleton, StatusBadge } from "@repo/ui";
import {
  ArrowRight,
  Building2,
  CreditCard,
  MapPin,
  ReceiptText,
  Wallet,
  Wrench,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { ErrorBlock } from "../components/ui/states";
import { MetricCard } from "../components/ui/metric-card";
import { PageHeader } from "../components/ui/page-header";
import { getPageTitle } from "../components/layout/navigation";
import { cn } from "../lib/cn";
import { formatHouseLocation } from "../lib/format";
import { useHouseContext } from "../lib/house-context";

function HousesLanding() {
  const {
    houses,
    selectedHouseId,
    selectHouse,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useHouseContext();

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nhà trọ"
        description="Chọn nhà đang làm việc để xem yêu cầu thuê, hợp đồng, hóa đơn và các nghiệp vụ theo từng nhà."
        actions={
          <Button
            variant="outline"
            disabled
            leftIcon={<Building2 className="size-4" aria-hidden />}
          >
            Tạo nhà (giai đoạn sau)
          </Button>
        }
      />

      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className="surface-panel space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <Skeleton className="h-5 w-32" />
                <Skeleton rounded="full" className="h-5 w-16" />
              </div>
              <Skeleton className="h-3 w-4/5" />
              <Skeleton className="h-3 w-3/5" />
              <Skeleton rounded="lg" className="h-9 w-28" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <ErrorBlock
          error={error}
          title="Không tải được danh sách nhà trọ"
          onRetry={refetch}
          retrying={isFetching}
        />
      ) : houses.length === 0 ? (
        <div className="surface-panel p-4 sm:p-6">
          <EmptyState
            icon={<Building2 className="size-5" aria-hidden />}
            title="Chưa có nhà trọ nào"
            description="Tạo nhà đầu tiên để bắt đầu quản lý phòng, hợp đồng và hóa đơn. Chức năng tạo nhà sẽ được hoàn thiện ở giai đoạn tiếp theo."
          />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {houses.map((house) => {
            const active = house.id === selectedHouseId;
            return (
              <article
                key={house.id}
                className={cn(
                  "surface-panel flex flex-col p-4 transition-colors",
                  active ? "border-primary/60 ring-1 ring-primary/20" : undefined,
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-semibold text-foreground">
                      {house.name}
                    </h2>
                    <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                      <MapPin
                        className="mt-px size-3.5 shrink-0"
                        strokeWidth={1.9}
                        aria-hidden
                      />
                      <span className="line-clamp-2">{formatHouseLocation(house)}</span>
                    </p>
                  </div>
                  <StatusBadge
                    domain="listing"
                    status={house.listingStatus}
                    className="shrink-0"
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Link
                    to={`/houses/${house.id}`}
                    onClick={() => selectHouse(house.id)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
                  >
                    {active ? "Đang làm việc" : "Chọn nhà"}
                    <ArrowRight className="size-3.5" strokeWidth={1.9} aria-hidden />
                  </Link>
                  {active ? (
                    <span className="text-xs font-medium text-finance-received">
                      Đã chọn
                    </span>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function DashboardLanding() {
  const { houses, selectedHouse, selectedHouseId, isLoading, isError, error, refetch, isFetching } =
    useHouseContext();

  const metrics = [
    {
      label: "Doanh thu tháng",
      icon: <Wallet className="size-[18px]" aria-hidden />,
      accent: "received" as const,
      hint: "Sẽ kết nối ở giai đoạn sau",
    },
    {
      label: "Còn phải thu",
      icon: <ReceiptText className="size-[18px]" aria-hidden />,
      accent: "outstanding" as const,
      hint: "Sẽ kết nối ở giai đoạn sau",
    },
    {
      label: "Quá hạn",
      icon: <CreditCard className="size-[18px]" aria-hidden />,
      accent: "overdue" as const,
      hint: "Sẽ kết nối ở giai đoạn sau",
    },
    {
      label: "Yêu cầu cần xử lý",
      icon: <Wrench className="size-[18px]" aria-hidden />,
      accent: "primary" as const,
      hint: "Sẽ kết nối ở giai đoạn sau",
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tổng quan"
        description="Bảng điều khiển chung cho hoạt động kinh doanh nhà trọ. Dữ liệu chi tiết sẽ được kết nối ở các giai đoạn tiếp theo."
        actions={
          <Link
            to="/houses"
            className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <Building2 className="size-4" aria-hidden />
            Quản lý nhà trọ
          </Link>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {metrics.map((metric) => (
          <MetricCard
            key={metric.label}
            label={metric.label}
            value="—"
            icon={metric.icon}
            accent={metric.accent}
            hint={metric.hint}
          />
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <section className="surface-panel p-4 sm:p-5 lg:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">Việc cần xử lý</h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
              Sắp có
            </span>
          </div>
          <EmptyState
            className="mt-4 border-0 bg-transparent"
            icon={<Wrench className="size-5" aria-hidden />}
            title="Chưa có dữ liệu cần xử lý"
            description="Các yêu cầu thuê, hóa đơn quá hạn và yêu cầu sửa chữa sẽ xuất hiện tại đây khi được kết nối."
          />
        </section>

        <section className="surface-panel p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-foreground">Nhà đang làm việc</h2>

          {isLoading ? (
            <div className="mt-4 space-y-3">
              <Skeleton className="h-5 w-32" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-3 w-3/4" />
              <Skeleton rounded="lg" className="h-9 w-28" />
            </div>
          ) : isError ? (
            <ErrorBlock
              error={error}
              title="Không tải được thông tin nhà đang làm việc"
              onRetry={refetch}
              retrying={isFetching}
              compact
              className="mt-4 border-0 bg-transparent px-0"
            />
          ) : selectedHouse !== null ? (
            <div className="mt-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-foreground">
                    {selectedHouse.name}
                  </p>
                  <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                    <MapPin className="mt-px size-3.5 shrink-0" aria-hidden />
                    <span className="line-clamp-2">
                      {formatHouseLocation(selectedHouse)}
                    </span>
                  </p>
                </div>
                <StatusBadge
                  domain="listing"
                  status={selectedHouse.listingStatus}
                  className="shrink-0"
                />
              </div>
              <p className="mt-3 text-xs text-muted-foreground">
                {houses.length} nhà trong tài khoản
              </p>
              <Link
                to={`/houses/${selectedHouseId ?? selectedHouse.id}`}
                className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary-hover"
              >
                Mở nhà đang làm việc
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            </div>
          ) : (
            <EmptyState
              className="mt-4 border-0 bg-transparent px-0 py-6"
              compact
              icon={<Building2 className="size-4" aria-hidden />}
              title={houses.length === 0 ? "Chưa có nhà trọ" : "Chưa chọn nhà"}
              description={
                houses.length === 0
                  ? "Tạo nhà đầu tiên để bắt đầu quản lý."
                  : "Chọn một nhà ở thanh công cụ phía trên để bắt đầu."
              }
              action={
                <Link
                  to="/houses"
                  className="inline-flex h-8 items-center justify-center rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Danh sách nhà
                </Link>
              }
            />
          )}
        </section>
      </div>
    </div>
  );
}

export function ConsolePlaceholderPage() {
  const location = useLocation();
  const { selectedHouse } = useHouseContext();
  const title = getPageTitle(location.pathname);

  if (location.pathname === "/houses") {
    return <HousesLanding />;
  }

  if (location.pathname === "/dashboard") {
    return <DashboardLanding />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title={title}
        description={
          selectedHouse === null
            ? "Khu vực này đang được hoàn thiện trong giai đoạn tiếp theo."
            : `Khu vực này của ${selectedHouse.name} đang được hoàn thiện trong giai đoạn tiếp theo.`
        }
        breadcrumbs={[
          { label: "Tổng quan", to: "/dashboard" },
          { label: title },
        ]}
      />

      <div className="surface-panel p-4 sm:p-6">
        <EmptyState
          icon={<Wrench className="size-5" aria-hidden />}
          title="Tính năng đang được xây dựng"
          description="Giai đoạn 01 tập trung vào nền tảng thiết kế, bộ component dùng chung và vỏ ứng dụng. Nội dung chi tiết sẽ được bổ sung ở các giai đoạn sau."
          action={
            <Link
              to="/dashboard"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium text-foreground transition-colors hover:bg-muted"
            >
              Về tổng quan
            </Link>
          }
        />
      </div>
    </div>
  );
}
