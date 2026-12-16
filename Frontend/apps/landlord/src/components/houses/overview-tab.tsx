import type { LandlordSubscription } from "@repo/types";
import type { House, HouseImage } from "@repo/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, StatusBadge, toast } from "@repo/ui";
import {
  ArrowRight,
  DoorOpen,
  Eye,
  Image as ImageIcon,
  Info,
  Lock,
  Send,
  Sparkles,
  Wrench,
} from "lucide-react";
import { cn } from "../../lib/cn";
import {
  formatCount,
  formatDateValue,
  formatHouseLocation,
} from "../../lib/format";
import { getErrorMessage } from "../../lib/errors";
import { landlordPropertyApi } from "../../lib/landlord-property-api";
import { queryKeys } from "../../lib/query-keys";
import { MoneyText } from "../ui/money-text";

type OverviewTabValue = "rooms" | "services" | "assets" | "images" | "settings";

export interface OverviewTabProps {
  house: House;
  images: HouseImage[];
  summary: { roomsCount: number; servicesCount: number };
  subscription: LandlordSubscription | undefined;
  canManageHouse: boolean;
  onNavigate: (tab: OverviewTabValue) => void;
}

const QUICK_ACTIONS = [
  {
    tab: "rooms",
    title: "Phòng",
    description: "Giá thuê, diện tích và trạng thái phòng",
    icon: DoorOpen,
  },
  {
    tab: "services",
    title: "Dịch vụ",
    description: "Điện, nước, internet và lịch sử giá",
    icon: Sparkles,
  },
  {
    tab: "assets",
    title: "Tài sản",
    description: "Thiết bị bàn giao theo từng phòng",
    icon: Wrench,
  },
  {
    tab: "images",
    title: "Ảnh",
    description: "Ảnh bìa và thư viện ảnh của nhà",
    icon: ImageIcon,
  },
] as const;

export function OverviewTab({
  house,
  images,
  summary,
  subscription,
  canManageHouse,
  onNavigate,
}: OverviewTabProps) {
  const queryClient = useQueryClient();

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.house(house.id) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.houses() });
  };

  const submitReview = useMutation({
    mutationFn: () => landlordPropertyApi.submitReview(house.id),
    onSuccess: async () => {
      toast.success("Đã gửi tin đăng để duyệt.");
      await invalidate();
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const setVisibility = useMutation({
    mutationFn: (visibility: "published" | "hidden") =>
      landlordPropertyApi.setVisibility(house.id, visibility),
    onSuccess: async (_, visibility) => {
      toast.success(
        visibility === "published" ? "Đã đăng lại tin." : "Đã ẩn tin đăng.",
      );
      await invalidate();
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  const writePending = submitReview.isPending || setVisibility.isPending;
  const actionHidden =
    !canManageHouse || house.hiddenByAdmin || writePending;

  const listingAction = (() => {
    if (house.hiddenByAdmin) return null;
    if (house.listingStatus === "draft" || house.listingStatus === "rejected") {
      return (
        <Button
          size="sm"
          loading={submitReview.isPending}
          disabled={actionHidden}
          leftIcon={<Send className="size-3.5" strokeWidth={1.9} aria-hidden />}
          onClick={() => submitReview.mutate()}
        >
          {house.listingStatus === "rejected" ? "Gửi duyệt lại" : "Gửi duyệt"}
        </Button>
      );
    }
    if (house.listingStatus === "published") {
      return (
        <Button
          size="sm"
          variant="outline"
          loading={setVisibility.isPending}
          disabled={actionHidden}
          onClick={() => setVisibility.mutate("hidden")}
        >
          Ẩn tin đăng
        </Button>
      );
    }
    if (house.listingStatus === "hidden") {
      return (
        <Button
          size="sm"
          loading={setVisibility.isPending}
          disabled={actionHidden}
          onClick={() => setVisibility.mutate("published")}
        >
          Đăng lại
        </Button>
      );
    }
    return null;
  })();

  const listingHint: Record<House["listingStatus"], string> = {
    draft: "Tin đang là bản nháp, chưa hiển thị với người thuê.",
    pending_review: "Tin đang chờ quản trị viên duyệt.",
    published: "Tin đang hiển thị công khai trên chợ thuê.",
    hidden: "Tin đã được ẩn khỏi chợ thuê.",
    rejected: "Tin bị từ chối, hãy chỉnh sửa rồi gửi duyệt lại.",
  };

  const imagesPreview = images.slice(0, 4);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Phòng" value={formatCount(summary.roomsCount)} unit="phòng" tone="primary" icon={DoorOpen} />
        <StatCard label="Dịch vụ" value={formatCount(summary.servicesCount)} unit="dịch vụ" tone="teal" icon={Sparkles} />
        <StatCard label="Lượt xem" value={formatCount(house.viewCount)} unit="lượt" tone="violet" icon={Eye} />
        <StatCard
          label="Ảnh"
          value={formatCount(images.length)}
          unit="ảnh"
          tone="amber"
          icon={ImageIcon}
        />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {QUICK_ACTIONS.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.tab}
                  type="button"
                  onClick={() => onNavigate(action.tab)}
                  className="group surface-panel flex items-start gap-3 p-4 text-left transition-colors outline-none hover:border-primary/35 hover:bg-primary/[0.03] focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
                    <Icon className="size-4" strokeWidth={1.9} aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {action.title}
                      </span>
                      <ArrowRight
                        className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                        strokeWidth={1.8}
                        aria-hidden
                      />
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                      {action.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <section className="surface-panel p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-foreground">Thư viện ảnh</h2>
              <button
                type="button"
                className="text-xs font-medium text-primary hover:underline"
                onClick={() => onNavigate("images")}
              >
                Quản lý ảnh
              </button>
            </div>
            {imagesPreview.length === 0 ? (
              <div className="mt-3 flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-4 py-8 text-center">
                <ImageIcon className="size-5 text-muted-foreground" strokeWidth={1.7} aria-hidden />
                <p className="text-xs text-muted-foreground">
                  Chưa có ảnh nào. Thêm ảnh để tin đăng hấp dẫn hơn.
                </p>
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {imagesPreview.map((image) => (
                  <button
                    key={image.id}
                    type="button"
                    onClick={() => onNavigate("images")}
                    className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {image.url !== null ? (
                      <img
                        src={image.url}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover transition-transform group-hover:scale-[1.03]"
                      />
                    ) : (
                      <span className="grid size-full place-items-center text-muted-foreground">
                        <ImageIcon className="size-5" strokeWidth={1.6} aria-hidden />
                      </span>
                    )}
                    {image.isPrimary ? (
                      <span className="absolute top-1.5 left-1.5 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Ảnh bìa
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="space-y-4">
          <section className="surface-panel p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">Tin đăng</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {listingHint[house.listingStatus]}
                </p>
              </div>
              <StatusBadge domain="listing" status={house.listingStatus} />
            </div>

            {house.rejectReason !== null && house.listingStatus === "rejected" ? (
              <p className="mt-3 rounded-lg border border-status-red-fg/20 bg-status-red-bg/50 px-3 py-2 text-xs leading-relaxed text-status-red-fg">
                {house.rejectReason}
              </p>
            ) : null}

            {house.hiddenByAdmin ? (
              <p className="mt-3 flex items-start gap-2 rounded-lg border border-border bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.9} aria-hidden />
                {house.hiddenReason ?? "Tin bị quản trị viên tạm ẩn."}
              </p>
            ) : null}

            {listingAction !== null ? (
              <div className="mt-3">{listingAction}</div>
            ) : canManageHouse && house.listingStatus === "pending_review" ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-muted px-2.5 py-1.5 text-xs text-muted-foreground">
                <Lock className="size-3.5" strokeWidth={1.9} aria-hidden />
                Đang chờ duyệt
              </p>
            ) : null}
          </section>

          <section className="surface-panel p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">Gói quản lý</h2>
            {subscription === undefined ? (
              <p className="mt-2 text-xs text-muted-foreground">
                Chưa có thông tin gói quản lý cho nhà này.
              </p>
            ) : (
              <div className="mt-2 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Trạng thái</span>
                  <StatusBadge domain="subscription" status={subscription.status} />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Phí mỗi tháng</span>
                  <MoneyText value={subscription.monthlyAmount} className="text-sm font-semibold" />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Hạn thanh toán</span>
                  <span className="text-sm font-medium text-foreground">
                    {formatDateValue(subscription.nextDueDate)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">Số phòng tính phí</span>
                  <span className="text-sm font-medium text-foreground tabular-nums">
                    {subscription.roomCount}
                  </span>
                </div>
              </div>
            )}
          </section>

          <section className="surface-panel p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">Thông tin nhà</h2>
            <dl className="mt-2 space-y-2 text-xs">
              <InfoRow label="Địa chỉ" value={formatHouseLocation(house)} />
              <InfoRow label="Mô tả" value={house.description ?? "Chưa cập nhật"} />
              <InfoRow label="Nội quy" value={house.rules ?? "Chưa cập nhật"} />
              <InfoRow label="Chỗ để xe" value={house.parkingInfo ?? "Chưa cập nhật"} />
              <InfoRow label="Giờ đóng cổng" value={house.curfewInfo ?? "Chưa cập nhật"} />
              <InfoRow
                label="Thanh toán trực tiếp"
                value={house.allowDirectPayment ? "Đang bật" : "Đang tắt"}
              />
              <InfoRow label="Ngày tạo" value={formatDateValue(house.createdAt)} />
            </dl>
            {canManageHouse ? (
              <button
                type="button"
                onClick={() => onNavigate("settings")}
                className="mt-3 text-xs font-medium text-primary hover:underline"
              >
                Chỉnh sửa thông tin
              </button>
            ) : null}
            {house.hiddenByAdmin ? null : (
              <p className="mt-3 flex items-start gap-1.5 border-t border-border pt-3 text-[11px] text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.9} aria-hidden />
                Mã nhà #{house.id} · slug {house.slug}
              </p>
            )}
            {house.hiddenByAdmin ? (
              <p className="mt-3 border-t border-border pt-3 text-[11px] text-muted-foreground">
                Mã nhà #{house.id} · slug {house.slug}
              </p>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}

type StatTone = "primary" | "teal" | "violet" | "amber";

const TONE_CLASS: Record<StatTone, string> = {
  primary: "bg-primary/10 text-primary",
  teal: "bg-status-teal-bg text-status-teal-fg",
  violet: "bg-status-violet-bg text-status-violet-fg",
  amber: "bg-status-amber-bg text-status-amber-fg",
};

function StatCard({
  label,
  value,
  unit,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  unit: string;
  tone: StatTone;
  icon: typeof Eye;
}) {
  return (
    <div className="surface-panel p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <span className={cn("grid size-8 place-items-center rounded-lg", TONE_CLASS[tone])}>
          <Icon className="size-4" strokeWidth={1.9} aria-hidden />
        </span>
      </div>
      <p className="mt-2 flex items-baseline gap-1">
        <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
          {value}
        </span>
        <span className="text-xs text-muted-foreground">{unit}</span>
      </p>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-28 shrink-0 text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 leading-relaxed text-foreground">{value}</dd>
    </div>
  );
}

