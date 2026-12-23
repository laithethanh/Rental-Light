import type { CreateRoomAssetInput, UploadResult } from "@repo/api-client";
import type {
  RoomAsset,
  RoomImage,
  RoomServiceAssignment,
  Service,
} from "@repo/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, ConfirmDialog, Sheet, TextField, toast } from "@repo/ui";
import { formatMoney, propertyTypeLabel } from "@repo/formatters";
import {
  Check,
  Image as ImageIcon,
  Pencil,
  Plus,
  Star,
  Trash2,
  Wrench,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import {
  getActionErrorMessage,
  getErrorMessage,
  refreshOnConflict,
} from "../../lib/errors";
import { formatCount } from "../../lib/format";
import { landlordPropertyApi } from "../../lib/landlord-property-api";
import {
  ASSET_CONDITION_LABEL,
  ROOM_STATUS_META,
  SERVICE_CALC_TYPE_LABEL,
  STATUS_VARIANT_CLASS,
  floorLabel,
} from "../../lib/property";
import { publicApi } from "../../lib/public-api";
import { queryKeys } from "../../lib/query-keys";
import { FileUploadField } from "../ui/file-upload-field";
import { MoneyText } from "../ui/money-text";
import { MultiSelectMenu } from "../ui/multi-select-menu";
import { ErrorBlock, LoadingBlock } from "../ui/states";
import { AssetFormModal } from "./asset-form-modal";

export interface RoomDetailSheetProps {
  roomId: number | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houseId: number;
  canManage: boolean;
  locked: boolean;
  onEdit?: () => void;
}

export function RoomDetailSheet({
  roomId,
  open,
  onOpenChange,
  houseId,
  canManage,
  locked,
  onEdit,
}: RoomDetailSheetProps) {
  const queryClient = useQueryClient();
  const writeBlocked = locked || !canManage;

  const detailQuery = useQuery({
    queryKey: queryKeys.room(roomId ?? 0),
    queryFn: () => landlordPropertyApi.getRoom(roomId as number),
    enabled: open && roomId !== null,
    staleTime: 10_000,
  });

  const detail = detailQuery.data;
  const room = detail?.room;

  const invalidateRoom = async () => {
    if (roomId === null) return;
    await queryClient.invalidateQueries({ queryKey: queryKeys.room(roomId) });
    await queryClient.invalidateQueries({
      queryKey: queryKeys.houseRoomList(houseId),
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.house(houseId) });
  };

  const statusMutation = useMutation({
    mutationFn: (status: "available" | "maintenance") =>
      landlordPropertyApi.updateRoomStatus(roomId as number, {
        status,
        version: room?.version ?? 0,
      }),
    onSuccess: async (updated) => {
      toast.success(
        updated.status === "maintenance"
          ? "Đã chuyển phòng sang bảo trì."
          : "Đã kết thúc bảo trì, phòng về trạng thái còn trống.",
      );
      await invalidateRoom();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      const action =
        room?.status === "maintenance"
          ? "Không thể kết thúc bảo trì phòng"
          : "Không thể chuyển phòng sang bảo trì";
      toast.error(
        getActionErrorMessage(error, action, "trạng thái phòng"),
      );
    },
  });

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={
        room === undefined ? "Chi tiết phòng" : `Phòng ${room.roomNumber}`
      }
      description={
        room === undefined ? undefined : (
          <span className="flex flex-wrap items-center gap-2">
            {floorLabel(room.floor)}
            <span
              className={cn(
                "inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
                STATUS_VARIANT_CLASS[ROOM_STATUS_META[room.status].variant],
              )}
            >
              {ROOM_STATUS_META[room.status].label}
            </span>
          </span>
        )
      }
      bodyClassName="space-y-6"
    >
      {detailQuery.isLoading ? (
        <LoadingBlock label="Đang tải thông tin phòng..." rows={3} />
      ) : detailQuery.isError || detail === undefined || room === undefined ? (
        <ErrorBlock
          error={detailQuery.error}
          title="Không tải được thông tin phòng"
          onRetry={() => void detailQuery.refetch()}
          retrying={detailQuery.isFetching}
        />
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                Thông tin cơ bản
              </h3>
              {onEdit !== undefined && canManage ? (
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Pencil className="size-3.5" strokeWidth={1.9} aria-hidden />}
                  onClick={onEdit}
                >
                  Sửa
                </Button>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/40 p-3.5">
              <DetailStat label="Giá thuê" value={formatMoney(room.priceRoom)} />
              <DetailStat label="Tiền cọc" value={formatMoney(room.depositAmount)} />
              <DetailStat
                label="Diện tích"
                value={room.area === null ? "—" : `${formatCount(room.area)} m²`}
              />
              <DetailStat
                label="Số người"
                value={`${room.currentPeople}/${room.maxPeople}`}
              />
              <div className="col-span-2">
                <DetailStat
                  label="Loại phòng (theo loại nhà)"
                  value={propertyTypeLabel(room.propertyType)}
                />
              </div>
            </div>

            {room.description !== null ? (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {room.description}
              </p>
            ) : null}

            {canManage ? (
              room.status === "available" || room.status === "maintenance" ? (
                <div className="flex flex-wrap items-center gap-2">
                  {room.status === "maintenance" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={statusMutation.isPending}
                      disabled={writeBlocked}
                      onClick={() => statusMutation.mutate("available")}
                    >
                      Kết thúc bảo trì
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      loading={statusMutation.isPending}
                      disabled={writeBlocked}
                      leftIcon={<Wrench className="size-3.5" strokeWidth={1.9} aria-hidden />}
                      onClick={() => statusMutation.mutate("maintenance")}
                    >
                      Chuyển sang bảo trì
                    </Button>
                  )}
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Trạng thái giữ chỗ và đã thuê được cập nhật tự động từ cọc và
                    hợp đồng.
                  </p>
                </div>
              ) : (
                <p className="rounded-lg bg-muted px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
                  Trạng thái phòng đang được quản lý tự động theo cọc/hợp đồng.
                </p>
              )
            ) : null}
          </section>

          <ImagesSection
            roomId={room.id}
            images={detail.images}
            canManage={canManage && !locked}
            onChanged={invalidateRoom}
          />

          <AmenitiesSection
            roomId={room.id}
            selected={detail.amenities}
            enabled={open}
            disabled={writeBlocked}
            onChanged={invalidateRoom}
          />

          <ServicesSection
            houseId={houseId}
            roomId={room.id}
            assignments={detail.services}
            enabled={open}
            disabled={writeBlocked}
            onChanged={invalidateRoom}
          />

          <AssetsSection
            roomId={room.id}
            assets={detail.assets}
            canCreate={canManage && !locked}
            canDelete={canManage && !locked}
            onChanged={invalidateRoom}
          />
        </>
      )}
    </Sheet>
  );
}

function DetailStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-foreground tabular-nums">
        {value}
      </p>
    </div>
  );
}

function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {description !== undefined ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

function AmenitiesSection({
  roomId,
  selected,
  enabled,
  disabled,
  onChanged,
}: {
  roomId: number;
  selected: { id: number; name: string }[];
  enabled: boolean;
  disabled: boolean;
  onChanged: () => Promise<void>;
}) {
  const queryClient = useQueryClient();

  const catalogQuery = useQuery({
    queryKey: queryKeys.amenityCatalog(),
    queryFn: () => publicApi.listAmenities(),
    staleTime: 60 * 60_000,
    enabled,
  });

  const [ids, setIds] = useState<number[]>(selected.map((item) => item.id));

  useEffect(() => {
    setIds(selected.map((item) => item.id));
  }, [selected]);

  const saveMutation = useMutation({
    mutationFn: () => landlordPropertyApi.replaceRoomAmenities(roomId, ids),
    onSuccess: async () => {
      toast.success("Đã cập nhật tiện ích phòng.");
      await onChanged();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error);
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể cập nhật tiện ích phòng",
          "tiện ích phòng",
        ),
      );
    },
  });

  const dirty =
    ids.length !== selected.length ||
    ids.some((id) => !selected.some((item) => item.id === id));

  const toggle = (id: number) => {
    setIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id],
    );
  };

  const catalog = catalogQuery.data?.amenities ?? [];
  const catalogIds = new Set(catalog.map((item) => item.id));
  const orphanSelected = selected.filter((item) => !catalogIds.has(item.id));

  return (
    <section className="space-y-3 border-t border-border pt-5">
      <SectionHeader
        title="Tiện ích phòng"
        description="Chọn các tiện ích đi kèm để hiển thị trong tin đăng."
      />

      {catalogQuery.isLoading ? (
        <p className="text-xs text-muted-foreground">Đang tải tiện ích...</p>
      ) : catalogQuery.isError ? (
        <button
          type="button"
          title={getErrorMessage(
            catalogQuery.error,
            "Không tải được danh mục tiện ích. Vui lòng thử lại.",
          )}
          className="text-xs font-medium text-primary hover:underline disabled:opacity-60"
          onClick={() => void catalogQuery.refetch()}
          disabled={catalogQuery.isFetching}
        >
          {catalogQuery.isFetching
            ? "Đang tải danh mục tiện ích..."
            : "Không tải được danh mục tiện ích. Thử lại"}
        </button>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {catalog.map((amenity) => {
            const active = ids.includes(amenity.id);
            return (
              <button
                key={amenity.id}
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => toggle(amenity.id)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
                  active
                    ? "border-primary bg-primary/10 text-primary"
                    : "border-border bg-card text-muted-foreground hover:border-primary/40 hover:text-foreground",
                )}
              >
                {active ? (
                  <Check className="size-3" strokeWidth={2.4} aria-hidden />
                ) : null}
                {amenity.name}
              </button>
            );
          })}
          {orphanSelected.map((amenity) => (
            <span
              key={amenity.id}
              className="inline-flex items-center gap-1 rounded-full border border-primary bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary"
            >
              <Check className="size-3" strokeWidth={2.4} aria-hidden />
              {amenity.name}
            </span>
          ))}
        </div>
      )}

      {!disabled && dirty ? (
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            loading={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            Lưu tiện ích
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setIds(selected.map((item) => item.id))}
            disabled={saveMutation.isPending}
          >
            Hoàn tác
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function ServicesSection({
  houseId,
  roomId,
  assignments,
  enabled,
  disabled,
  onChanged,
}: {
  houseId: number;
  roomId: number;
  assignments: RoomServiceAssignment[];
  enabled: boolean;
  disabled: boolean;
  onChanged: () => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const servicesQuery = useQuery({
    queryKey: queryKeys.houseServiceList(houseId),
    queryFn: () => landlordPropertyApi.listServices(houseId, { limit: 100 }),
    staleTime: 30_000,
    enabled: enabled && !disabled,
  });

  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);

  const available = (servicesQuery.data?.data ?? []).filter(
    (service) =>
      service.isActive &&
      !assignments.some((assignment) => assignment.serviceId === service.id),
  );

  const assignMutation = useMutation({
    mutationFn: (serviceIds: number[]) =>
      landlordPropertyApi.replaceRoomServices(roomId, {
        services: [
          ...assignments.map((assignment) => ({
            serviceId: assignment.serviceId,
            quantity: assignment.quantity,
            customPrice: assignment.customPrice,
          })),
          ...serviceIds.map((serviceId) => ({ serviceId, quantity: "1" })),
        ],
      }),
    onSuccess: async (_result, serviceIds) => {
      toast.success(
        serviceIds.length === 1
          ? "Đã gán dịch vụ cho phòng."
          : `Đã gán ${serviceIds.length} dịch vụ cho phòng.`,
      );
      setSelectedServiceIds([]);
      await onChanged();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      toast.error(
        getActionErrorMessage(error, "Không thể gán dịch vụ cho phòng", "dịch vụ của phòng"),
      );
    },
  });

  const removeMutation = useMutation({
    mutationFn: (serviceId: number) =>
      landlordPropertyApi.removeRoomService(roomId, serviceId),
    onSuccess: async () => {
      toast.success("Đã bỏ dịch vụ khỏi phòng.");
      await onChanged();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      toast.error(
        getActionErrorMessage(error, "Không thể bỏ dịch vụ khỏi phòng", "dịch vụ của phòng"),
      );
    },
  });

  return (
    <section className="space-y-3 border-t border-border pt-5">
      <SectionHeader
        title="Dịch vụ của phòng"
        description="Dịch vụ được gán sẽ được tính vào hóa đơn hằng tháng."
      />

      {assignments.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
          Phòng chưa được gán dịch vụ nào.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {assignments.map((assignment) => (
            <ServiceRow
              key={assignment.serviceId}
              assignment={assignment}
              roomId={roomId}
              disabled={disabled}
              onChanged={onChanged}
              onRemove={() => removeMutation.mutate(assignment.serviceId)}
              removing={
                removeMutation.isPending &&
                removeMutation.variables === assignment.serviceId
              }
            />
          ))}
        </ul>
      )}

      {!disabled && available.length > 0 ? (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <label
              htmlFor="room-service-add"
              className="mb-1 block text-xs font-medium text-foreground"
            >
              Gán thêm dịch vụ
            </label>
            <MultiSelectMenu
              id="room-service-add"
              ariaLabel="Chọn dịch vụ để gán"
              className="w-full"
              values={selectedServiceIds}
              onChange={setSelectedServiceIds}
              placeholder="Chọn dịch vụ"
              options={available.map((service) => ({
                value: String(service.id),
                label: `${service.name} · ${formatMoney(service.price)}`,
              }))}
            />
          </div>
          <Button
            size="sm"
            leftIcon={<Plus className="size-3.5" strokeWidth={2} aria-hidden />}
            loading={assignMutation.isPending}
            disabled={selectedServiceIds.length === 0}
            onClick={() => {
              const values = selectedServiceIds
                .map(Number)
                .filter((value) => Number.isInteger(value) && value > 0);
              if (values.length > 0) {
                assignMutation.mutate(values);
              }
            }}
          >
            Gán
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function ServiceRow({
  assignment,
  roomId,
  disabled,
  onChanged,
  onRemove,
  removing,
}: {
  assignment: RoomServiceAssignment;
  roomId: number;
  disabled: boolean;
  onChanged: () => Promise<void>;
  onRemove: () => void;
  removing: boolean;
}) {
  const queryClient = useQueryClient();
  const service: Service | null = assignment.service ?? null;
  const [quantity, setQuantity] = useState(assignment.quantity);
  const [customPrice, setCustomPrice] = useState(assignment.customPrice ?? "");

  useEffect(() => {
    setQuantity(assignment.quantity);
    setCustomPrice(assignment.customPrice ?? "");
  }, [assignment.quantity, assignment.customPrice]);

  const dirty =
    quantity !== assignment.quantity ||
    customPrice !== (assignment.customPrice ?? "");

  const saveMutation = useMutation({
    mutationFn: () =>
      landlordPropertyApi.updateRoomService(roomId, assignment.serviceId, {
        quantity,
        customPrice: customPrice.trim() === "" ? null : customPrice.trim(),
      }),
    onSuccess: async () => {
      toast.success("Đã cập nhật dịch vụ của phòng.");
      await onChanged();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error);
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể cập nhật dịch vụ của phòng",
          "dịch vụ của phòng",
        ),
      );
    },
  });

  return (
    <li className="space-y-2 bg-card px-3 py-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {service?.name ?? `Dịch vụ #${assignment.serviceId}`}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted-foreground">
            {service != null ? (
              <>
                <span>{SERVICE_CALC_TYPE_LABEL[service.calcType]}</span>
                <span aria-hidden>·</span>
                <span>{service.unit}</span>
                <span aria-hidden>·</span>
              </>
            ) : null}
            <MoneyText
              value={assignment.customPrice ?? service?.price ?? null}
              className="text-[11px] font-semibold"
            />
          </p>
        </div>
        {!disabled ? (
          <button
            type="button"
            onClick={onRemove}
            disabled={removing}
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
            aria-label="Bỏ dịch vụ khỏi phòng"
          >
            <Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden />
          </button>
        ) : null}
      </div>

      {!disabled ? (
        <div
          className={
            service?.calcType === "per_quantity"
              ? "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2"
              : "grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"
          }
        >
          {service?.calcType === "per_quantity" ? (
            <TextField
              aria-label="Số lượng"
              placeholder="Số lượng"
              inputMode="decimal"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              className="h-8 text-xs"
            />
          ) : null}
          <TextField
            aria-label="Đơn giá riêng"
            inputMode="decimal"
            placeholder="Đơn giá riêng"
            value={customPrice}
            onChange={(event) => setCustomPrice(event.target.value)}
            className="h-8 text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            className="h-8"
            disabled={!dirty}
            loading={saveMutation.isPending}
            onClick={() => saveMutation.mutate()}
          >
            Lưu
          </Button>
        </div>
      ) : null}
    </li>
  );
}

function AssetsSection({
  roomId,
  assets,
  canCreate,
  canDelete,
  onChanged,
}: {
  roomId: number;
  assets: RoomAsset[];
  canCreate: boolean;
  canDelete: boolean;
  onChanged: () => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RoomAsset | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoomAsset | null>(null);

  const saveMutation = useMutation({
    mutationFn: async (input: CreateRoomAssetInput) => {
      if (editing === null) {
        return landlordPropertyApi.createRoomAsset(roomId, input);
      }
      return landlordPropertyApi.updateRoomAsset(roomId, editing.id, input);
    },
    onSuccess: async () => {
      toast.success(editing === null ? "Đã thêm tài sản." : "Đã cập nhật tài sản.");
      setFormOpen(false);
      setEditing(null);
      await onChanged();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error);
      const action =
        editing === null ? "Không thể thêm tài sản" : "Không thể cập nhật tài sản";
      toast.error(
        getActionErrorMessage(error, action, "tài sản bàn giao"),
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (assetId: number) =>
      landlordPropertyApi.deleteRoomAsset(roomId, assetId),
    onSuccess: async () => {
      toast.success("Đã xóa tài sản.");
      setDeleteTarget(null);
      await onChanged();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error);
      toast.error(
        getActionErrorMessage(error, "Không thể xóa tài sản", "tài sản bàn giao"),
      );
    },
  });

  return (
    <section className="space-y-3 border-t border-border pt-5">
      <SectionHeader
        title="Tài sản bàn giao"
        description="Kiểm kê thiết bị đi kèm phòng khi nhận và trả phòng."
        action={
          canCreate ? (
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Plus className="size-3.5" strokeWidth={2} aria-hidden />}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              Thêm
            </Button>
          ) : undefined
        }
      />

      {assets.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
          Chưa có tài sản nào được ghi nhận cho phòng này.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
          {assets.map((asset) => (
            <li
              key={asset.id}
              className="flex items-center gap-3 bg-card px-3 py-2.5"
            >
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <Wrench className="size-3.5" strokeWidth={1.9} aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {asset.name}
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                    ×{asset.quantity}
                  </span>
                </p>
                {asset.note !== null ? (
                  <p className="truncate text-[11px] text-muted-foreground">
                    {asset.note}
                  </p>
                ) : null}
              </div>
              <span
                className={cn(
                  "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                  asset.conditionStatus === "good"
                    ? "bg-status-green-bg text-status-green-fg"
                    : asset.conditionStatus === "missing"
                      ? "bg-status-gray-bg text-status-gray-fg"
                      : "bg-status-red-bg text-status-red-fg",
                )}
              >
                {ASSET_CONDITION_LABEL[asset.conditionStatus]}
              </span>
              {canCreate || canDelete ? (
                <div className="flex items-center gap-0.5">
                  {canCreate ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(asset);
                        setFormOpen(true);
                      }}
                      className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      aria-label="Sửa tài sản"
                    >
                      <Pencil className="size-3.5" strokeWidth={1.9} aria-hidden />
                    </button>
                  ) : null}
                  {canDelete ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(asset)}
                      className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      aria-label="Xóa tài sản"
                    >
                      <Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden />
                    </button>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <AssetFormModal
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditing(null);
        }}
        asset={editing}
        onSubmit={async (input) => {
          await saveMutation.mutateAsync(input as CreateRoomAssetInput);
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Xóa tài sản ${deleteTarget?.name ?? ""}?`}
        description="Tài sản sẽ bị xóa khỏi biên bản bàn giao của phòng."
        confirmLabel="Xóa"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget !== null) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </section>
  );
}

function ImagesSection({
  roomId,
  images,
  canManage,
  onChanged,
}: {
  roomId: number;
  images: RoomImage[];
  canManage: boolean;
  onChanged: () => Promise<void>;
}) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<UploadResult[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<RoomImage | null>(null);

  const attachMutation = useMutation({
    mutationFn: async (uploads: UploadResult[]) => {
      for (const [index, upload] of uploads.entries()) {
        await landlordPropertyApi.addRoomImage(roomId, {
          mediaId: upload.mediaId,
          isPrimary: images.length === 0 && index === 0,
          sortOrder: images.length + index,
        });
      }
    },
    onSuccess: async () => {
      toast.success("Đã thêm ảnh phòng.");
      setPending([]);
      await onChanged();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error);
      toast.error(
        getActionErrorMessage(error, "Không thể thêm ảnh phòng", "ảnh phòng"),
      );
    },
  });

  const primaryMutation = useMutation({
    mutationFn: (imageId: number) =>
      landlordPropertyApi.setRoomPrimaryImage(roomId, imageId),
    onSuccess: async () => {
      toast.success("Đã đặt ảnh chính.");
      await onChanged();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error);
      toast.error(
        getActionErrorMessage(error, "Không thể đặt ảnh chính cho phòng", "ảnh phòng"),
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (imageId: number) =>
      landlordPropertyApi.deleteRoomImage(roomId, imageId),
    onSuccess: async () => {
      toast.success("Đã xóa ảnh phòng.");
      setDeleteTarget(null);
      await onChanged();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error);
      toast.error(
        getActionErrorMessage(error, "Không thể xóa ảnh phòng", "ảnh phòng"),
      );
    },
  });

  return (
    <section className="space-y-3 border-t border-border pt-5">
      <SectionHeader
        title="Ảnh phòng"
        description="Ảnh thực tế giúp người thuê hình dung không gian."
      />

      {images.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
          Chưa có ảnh phòng.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {images.map((image) => (
            <div
              key={image.id}
              className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-border bg-muted"
            >
              {image.url !== null ? (
                <img
                  src={image.url}
                  alt=""
                  loading="lazy"
                  className="size-full object-cover"
                />
              ) : (
                <span className="grid size-full place-items-center text-muted-foreground">
                  <ImageIcon className="size-5" strokeWidth={1.6} aria-hidden />
                </span>
              )}
              {image.isPrimary ? (
                <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  <Star className="size-2.5" strokeWidth={2} aria-hidden />
                  Ảnh chính
                </span>
              ) : null}
              {canManage ? (
                <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-end gap-1">
                  {!image.isPrimary ? (
                    <button
                      type="button"
                      onClick={() => primaryMutation.mutate(image.id)}
                      disabled={primaryMutation.isPending}
                      className="inline-flex h-6 items-center rounded-md bg-black/60 px-1.5 text-[10px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none disabled:opacity-60"
                    >
                      Đặt chính
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(image)}
                    className="inline-flex size-6 items-center justify-center rounded-md bg-black/60 text-white backdrop-blur-sm transition-colors hover:bg-destructive focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                    aria-label="Xóa ảnh phòng"
                  >
                    <Trash2 className="size-3" strokeWidth={2} aria-hidden />
                  </button>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {canManage ? (
        <div className="space-y-2">
          <FileUploadField
            label="Thêm ảnh phòng"
            purpose="room"
            multiple
            maxFiles={8}
            accept="image/*"
            value={pending}
            onChange={setPending}
            hint="Ảnh JPG/PNG, tối đa 10MB mỗi ảnh."
          />
          {pending.length > 0 ? (
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                loading={attachMutation.isPending}
                onClick={() => attachMutation.mutate(pending)}
              >
                Lưu {pending.length} ảnh
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setPending([])}
                disabled={attachMutation.isPending}
              >
                Bỏ chọn
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Xóa ảnh phòng?"
        description="Ảnh sẽ bị gỡ khỏi phòng và không hiển thị trong tin đăng."
        confirmLabel="Xóa ảnh"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget !== null) deleteMutation.mutate(deleteTarget.id);
        }}
      />
    </section>
  );
}
