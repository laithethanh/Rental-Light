import type { MeterReading } from "@repo/types";
import { formatMoney } from "@repo/formatters";
import { Button, EmptyState, toast } from "@repo/ui";
import { Gauge, Save, ShieldAlert } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { MeterReadingCards } from "../components/billing/meter-reading-cards";
import { MeterReadingGrid } from "../components/billing/meter-reading-grid";
import { MetricStrip } from "../components/billing/metric-strip";
import { PeriodPicker } from "../components/billing/period-picker";
import { ReadingHistorySheet } from "../components/billing/reading-history-sheet";
import {
  type ReadingDraft,
  type ReadingDraftPatch,
  isReadingDraftDirty,
  validateReadingDraft,
} from "../components/billing/reading-draft";
import { sanitizeMeterInput } from "../lib/billing";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { SubscriptionLockBanner } from "../components/ui/subscription-lock-banner";
import { useBillActions } from "../hooks/use-bills";
import { useHouseSubscription } from "../hooks/use-house-subscription";
import {
  useHouseMeterServices,
  useHouseReadings,
  useHouseRooms,
  useRoomServiceAssignments,
} from "../hooks/use-meter-readings";
import { usePermissions } from "../hooks/use-permissions";
import { useHouseContext } from "../lib/house-context";
import { PERMISSION_CODES } from "../lib/permissions";

type EditMap = Record<number, ReadingDraftPatch>;

const previousPeriod = (
  month: number,
  year: number,
): { month: number; year: number } => {
  const date = new Date(year, month - 1, 1);
  date.setMonth(date.getMonth() - 1);
  return { month: date.getMonth() + 1, year: date.getFullYear() };
};

const pickReading = (
  readings: readonly MeterReading[],
  roomId: number,
  serviceId: number,
  readingType: ReadingDraft["readingType"] | undefined,
): MeterReading | null => {
  const matches = readings.filter(
    (reading) => reading.roomId === roomId && reading.serviceId === serviceId,
  );

  if (readingType !== undefined) {
    return matches.find((reading) => reading.readingType === readingType) ?? null;
  }

  return (
    matches.find((reading) => reading.readingType === "monthly") ??
    matches[0] ??
    null
  );
};

export function MeterReadingsPage() {
  const params = useParams();
  const { selectedHouseId, selectedHouse } = useHouseContext();
  const permissions = usePermissions();

  const routeHouseId = Number(params.houseId);
  const houseId =
    Number.isInteger(routeHouseId) && routeHouseId > 0
      ? routeHouseId
      : selectedHouseId;

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.METER_RECORD)) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Ghi chỉ số"
          breadcrumbs={[
            { label: "Nhà trọ", to: "/houses" },
            { label: "Ghi chỉ số" },
          ]}
        />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền ghi chỉ số điện nước cho nhà này."
        />
      </div>
    );
  }

  if (houseId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Ghi chỉ số" />
        <EmptyState
          icon={<Gauge className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Chưa chọn nhà"
          description="Chọn một nhà trọ để ghi chỉ số điện nước."
        />
      </div>
    );
  }

  return (
    <MeterReadingsContent
      houseId={houseId}
      houseName={
        selectedHouse !== null && selectedHouse.id === houseId
          ? selectedHouse.name
          : "Nhà trọ"
      }
    />
  );
}

interface MeterReadingsContentProps {
  houseId: number;
  houseName: string;
}

function MeterReadingsContent({ houseId, houseName }: MeterReadingsContentProps) {
  const navigate = useNavigate();
  const subscription = useHouseSubscription(houseId);
  const locked = subscription.locked;

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [serviceId, setServiceId] = useState<number | null>(null);
  const [edits, setEdits] = useState<EditMap>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [historyTarget, setHistoryTarget] = useState<{
    id: number;
    number: string;
  } | null>(null);

  const servicesQuery = useHouseMeterServices(houseId);
  const meterServices = servicesQuery.meterServices;

  const roomsQuery = useHouseRooms(houseId);
  const rooms = useMemo(() => roomsQuery.data?.data ?? [], [roomsQuery.data]);

  const roomIds = useMemo(() => rooms.map((room) => room.id), [rooms]);
  const assignments = useRoomServiceAssignments(roomIds);

  const prevPeriod = useMemo(() => previousPeriod(month, year), [month, year]);
  const readingsQuery = useHouseReadings(houseId, month, year, !locked);
  const prevReadingsQuery = useHouseReadings(
    houseId,
    prevPeriod.month,
    prevPeriod.year,
    !locked,
  );

  const readings = useMemo(
    () => readingsQuery.data ?? [],
    [readingsQuery.data],
  );
  const prevReadings = useMemo(
    () => prevReadingsQuery.data ?? [],
    [prevReadingsQuery.data],
  );

  const selectedService = useMemo(
    () => meterServices.find((service) => service.id === serviceId) ?? null,
    [meterServices, serviceId],
  );

  useEffect(() => {
    if (meterServices.length === 0) {
      setServiceId(null);
      return;
    }

    setServiceId((current) =>
      current !== null && meterServices.some((service) => service.id === current)
        ? current
        : (meterServices[0]?.id ?? null),
    );
  }, [meterServices]);

  useEffect(() => {
    setEdits({});
    setErrors({});
  }, [serviceId, month, year]);

  const eligibleRooms = useMemo(() => {
    if (serviceId === null) return [];

    return rooms.filter((room) =>
      assignments.map.get(room.id)?.has(serviceId),
    );
  }, [assignments.map, rooms, serviceId]);

  const drafts = useMemo<ReadingDraft[]>(() => {
    if (serviceId === null) return [];

    return eligibleRooms.map((room) => {
      const edit = edits[room.id] ?? {};
      const saved = pickReading(
        readings,
        room.id,
        serviceId,
        edit.readingType,
      );
      const previous = pickReading(
        prevReadings,
        room.id,
        serviceId,
        "monthly",
      );

      return {
        roomId: room.id,
        roomNumber: room.roomNumber,
        saved,
        oldValue:
          edit.oldValue ??
          saved?.oldValue ??
          previous?.newValue ??
          "",
        newValue: edit.newValue ?? saved?.newValue ?? "",
        readingType: edit.readingType ?? saved?.readingType ?? "monthly",
        isMeterReset: edit.isMeterReset ?? saved?.isMeterReset ?? false,
        imageMediaId:
          edit.imageMediaId !== undefined
            ? edit.imageMediaId
            : (saved?.imageProofMediaId ?? null),
        error: errors[room.id] ?? null,
      };
    });
  }, [eligibleRooms, edits, errors, prevReadings, readings, serviceId]);

  const dirtyDrafts = useMemo(
    () => drafts.filter(isReadingDraftDirty),
    [drafts],
  );
  const filledCount = drafts.filter(
    (draft) => draft.saved !== null || draft.newValue.trim() !== "",
  ).length;

  const { saveReadings } = useBillActions(houseId);

  const patchReading = (roomId: number, patch: ReadingDraftPatch) => {
    const next: ReadingDraftPatch = { ...patch };
    if (next.oldValue !== undefined) {
      next.oldValue = sanitizeMeterInput(next.oldValue);
    }
    if (next.newValue !== undefined) {
      next.newValue = sanitizeMeterInput(next.newValue);
    }

    setEdits((current) => ({
      ...current,
      [roomId]: { ...current[roomId], ...next },
    }));
    setErrors((current) => {
      if (current[roomId] === undefined) return current;
      const next = { ...current };
      delete next[roomId];
      return next;
    });
  };

  useEffect(() => {
    if (dirtyDrafts.length === 0) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [dirtyDrafts.length]);

  const changePeriod = (nextMonth: number, nextYear: number) => {
    if (
      dirtyDrafts.length > 0 &&
      !window.confirm(
        "Chỉ số chưa lưu sẽ bị bỏ. Bạn có chắc muốn đổi kỳ?",
      )
    ) {
      return;
    }
    setMonth(nextMonth);
    setYear(nextYear);
  };

  const changeService = (nextServiceId: number) => {
    if (nextServiceId === serviceId) return;
    if (
      dirtyDrafts.length > 0 &&
      !window.confirm(
        "Chỉ số chưa lưu của dịch vụ hiện tại sẽ bị bỏ. Bạn có chắc muốn chuyển dịch vụ?",
      )
    ) {
      return;
    }
    setServiceId(nextServiceId);
  };

  const handleSave = () => {
    if (serviceId === null || dirtyDrafts.length === 0) return;

    const nextErrors: Record<number, string> = {};
    for (const draft of dirtyDrafts) {
      const message = validateReadingDraft(draft);
      if (message !== null) nextErrors[draft.roomId] = message;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast.error("Vui lòng kiểm tra lại chỉ số đã nhập.");
      return;
    }

    saveReadings.mutate(
      {
        month,
        year,
        readings: dirtyDrafts.map((draft) => ({
          roomId: draft.roomId,
          serviceId,
          readingType: draft.readingType,
          oldValue: draft.oldValue.trim() === "" ? "0" : draft.oldValue.trim(),
          newValue: draft.newValue.trim(),
          isMeterReset: draft.isMeterReset,
          imageProofMediaId: draft.imageMediaId,
        })),
      },
      {
        onSuccess: async () => {
          await readingsQuery.refetch();
          setEdits({});
          setErrors({});
        },
      },
    );
  };

  const isInitialLoading =
    servicesQuery.isLoading || roomsQuery.isLoading || assignments.isLoading;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: "Nhà trọ", to: "/houses" },
          {
            label: houseName,
            to: `/houses/${houseId}?tab=overview`,
          },
          { label: "Chỉ số" },
        ]}
        title="Ghi chỉ số điện nước"
        description="Nhập chỉ số theo tháng cho các phòng đã gán dịch vụ tính theo đồng hồ. Chỉ số sẽ được dùng khi tạo hóa đơn."
        actions={
          <PeriodPicker
            month={month}
            year={year}
            onChange={changePeriod}
            disabled={locked}
          />
        }
      />

      {locked ? (
        <SubscriptionLockBanner description="Gia hạn gói để tiếp tục ghi chỉ số và tạo hóa đơn cho nhà này." />
      ) : null}

      {servicesQuery.isError ? (
        <ErrorBlock
          error={servicesQuery.error}
          onRetry={() => void servicesQuery.refetch()}
          retrying={servicesQuery.isFetching}
        />
      ) : null}

      {roomsQuery.isError ? (
        <ErrorBlock
          error={roomsQuery.error}
          onRetry={() => void roomsQuery.refetch()}
          retrying={roomsQuery.isFetching}
        />
      ) : null}

      {!locked && readingsQuery.isError ? (
        <ErrorBlock
          error={readingsQuery.error}
          title="Không tải được chỉ số"
          onRetry={() => void readingsQuery.refetch()}
          retrying={readingsQuery.isFetching}
        />
      ) : null}

      {isInitialLoading ? (
        <PageSkeleton showMetrics={false} />
      ) : servicesQuery.isError || roomsQuery.isError ? null : meterServices
          .length === 0 ? (
        <EmptyState
          icon={<Gauge className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Chưa có dịch vụ tính theo chỉ số"
          description="Thêm dịch vụ điện, nước với cách tính theo đồng hồ rồi gán cho phòng để bắt đầu ghi chỉ số."
          action={
            <Button
              variant="outline"
              onClick={() => navigate(`/houses/${houseId}/services`)}
            >
              Quản lý dịch vụ
            </Button>
          }
        />
      ) : (
        <>
          <div className="surface-panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="text-xs font-medium text-muted-foreground">
                Dịch vụ
              </label>
              <select
                className="h-9 rounded-lg border border-input bg-card px-2.5 text-sm font-medium text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60"
                value={serviceId ?? ""}
                disabled={locked || meterServices.length <= 1}
                onChange={(event) => changeService(Number(event.target.value))}
              >
                {meterServices.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name} ({service.unit})
                  </option>
                ))}
              </select>
              {selectedService !== null ? (
                <p className="text-xs text-muted-foreground">
                  Đơn giá {formatMoney(selectedService.price)}/{selectedService.unit}
                </p>
              ) : null}
            </div>

            <MetricStrip
              items={[
                { label: "Phòng áp dụng", value: drafts.length },
                { label: "Đã nhập", value: filledCount },
                {
                  label: "Chưa nhập",
                  value: Math.max(0, drafts.length - filledCount),
                },
              ]}
            />
          </div>

          {assignments.isError ? (
            <ErrorBlock
              error={null}
              title="Không tải được dịch vụ của phòng"
              action={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => window.location.reload()}
                >
                  Tải lại trang
                </Button>
              }
            />
          ) : eligibleRooms.length === 0 ? (
            <EmptyState
              icon={<Gauge className="size-5" strokeWidth={1.8} aria-hidden />}
              title="Chưa gán dịch vụ cho phòng"
              description="Dịch vụ này chưa được gán cho phòng nào. Vào phần Phòng để gán dịch vụ tính theo đồng hồ."
              action={
                <Button
                  variant="outline"
                  onClick={() => navigate(`/houses/${houseId}/rooms`)}
                >
                  Quản lý phòng
                </Button>
              }
            />
          ) : (
            <>
              <MeterReadingGrid
                drafts={drafts}
                disabled={locked || saveReadings.isPending}
                onPatch={patchReading}
                onOpenHistory={(roomId) => {
                  const room = drafts.find((draft) => draft.roomId === roomId);
                  if (room !== undefined) {
                    setHistoryTarget({
                      id: roomId,
                      number: room.roomNumber,
                    });
                  }
                }}
              />
              <MeterReadingCards
                drafts={drafts}
                disabled={locked || saveReadings.isPending}
                onPatch={patchReading}
                onOpenHistory={(roomId) => {
                  const room = drafts.find((draft) => draft.roomId === roomId);
                  if (room !== undefined) {
                    setHistoryTarget({
                      id: roomId,
                      number: room.roomNumber,
                    });
                  }
                }}
              />

              <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/95 px-4 py-3 shadow-pop backdrop-blur">
                <p className="text-sm text-muted-foreground">
                  {dirtyDrafts.length === 0
                    ? "Mọi thay đổi đã được lưu."
                    : `${dirtyDrafts.length} phòng có chỉ số chưa lưu.`}
                </p>
                <Button
                  loading={saveReadings.isPending}
                  disabled={locked || dirtyDrafts.length === 0}
                  leftIcon={<Save className="size-4" strokeWidth={1.9} aria-hidden />}
                  onClick={handleSave}
                >
                  Lưu chỉ số
                </Button>
              </div>
            </>
          )}
        </>
      )}

      <ReadingHistorySheet
        open={historyTarget !== null}
        onOpenChange={(open) => {
          if (!open) setHistoryTarget(null);
        }}
        houseId={houseId}
        roomId={historyTarget?.id ?? null}
        roomNumber={historyTarget?.number ?? null}
        year={year}
      />
    </div>
  );
}
