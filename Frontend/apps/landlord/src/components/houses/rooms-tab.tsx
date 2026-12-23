import type { CreateRoomInput, UpdateRoomInput } from "@repo/api-client";
import { formatMoney, propertyTypeLabel } from "@repo/formatters";
import { ROOM_STATUSES, type Room, type RoomStatus } from "@repo/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Pagination,
  TextField,
  toast,
} from "@repo/ui";
import { Select } from "../ui/select";
import {
  DoorOpen,
  EyeOff,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { cn } from "../../lib/cn";
import { getActionErrorMessage, refreshOnConflict } from "../../lib/errors";
import { formatCount } from "../../lib/format";
import { landlordPropertyApi } from "../../lib/landlord-property-api";
import {
  ROOM_STATUS_META,
  STATUS_VARIANT_CLASS,
  floorLabel,
} from "../../lib/property";
import { queryKeys } from "../../lib/query-keys";
import { ErrorBlock, LoadingBlock } from "../ui/states";
import { RoomDetailSheet } from "./room-detail-sheet";
import { RoomFormModal } from "./room-form-modal";

const PAGE_SIZE = 24;
const EMPTY_ROOMS: Room[] = [];

const isRoomStatus = (value: string): value is RoomStatus =>
  (ROOM_STATUSES as readonly string[]).includes(value);

export interface RoomsTabProps {
  houseId: number;
  roomCount: number;
  canManage: boolean;
  locked: boolean;
}

export function RoomsTab({
  houseId,
  roomCount,
  canManage,
  locked,
}: RoomsTabProps) {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const canCreate = canManage;
  const canDelete = canManage;
  const canEdit = canManage;

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<RoomStatus | "">("");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingRoom, setEditingRoom] = useState<Room | null>(null);
  const [detailRoomId, setDetailRoomId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Room | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const params = useMemo(
    () => ({
      page,
      limit: PAGE_SIZE,
      ...(search === "" ? {} : { search }),
      ...(status === "" ? {} : { status }),
    }),
    [page, search, status],
  );

  const roomsQuery = useQuery({
    queryKey: queryKeys.houseRoomList(houseId, params),
    queryFn: () => landlordPropertyApi.listRooms(houseId, params),
    staleTime: 20_000,
    placeholderData: (previous) => previous,
  });

  const invalidateRooms = async () => {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.houseRoomList(houseId),
    });
    await queryClient.invalidateQueries({ queryKey: queryKeys.house(houseId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.houses() });
  };

  const saveRoom = useMutation({
    mutationFn: async (input: CreateRoomInput | UpdateRoomInput) => {
      if (editingRoom === null) {
        return landlordPropertyApi.createRoom(houseId, input as CreateRoomInput);
      }
      return landlordPropertyApi.updateRoom(
        editingRoom.id,
        input as UpdateRoomInput,
      );
    },
    onSuccess: async (saved) => {
      toast.success(
        editingRoom === null
          ? `Đã tạo phòng ${saved.roomNumber}.`
          : `Đã cập nhật phòng ${saved.roomNumber}.`,
      );
      setFormOpen(false);
      setEditingRoom(null);
      await invalidateRooms();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      const action =
        editingRoom === null
          ? "Không thể thêm phòng"
          : "Không thể cập nhật phòng";
      toast.error(
        getActionErrorMessage(error, action, "thông tin phòng"),
      );
    },
  });

  const deleteRoom = useMutation({
    mutationFn: (roomId: number) => landlordPropertyApi.deleteRoom(roomId),
    onSuccess: async () => {
      toast.success("Đã xóa phòng.");
      setDeleteTarget(null);
      await invalidateRooms();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      toast.error(
        getActionErrorMessage(error, "Không thể xóa phòng", "thông tin phòng"),
      );
    },
  });

  const rooms = roomsQuery.data?.data ?? EMPTY_ROOMS;
  const pagination = roomsQuery.data?.pagination ?? null;
  const writeBlocked = locked || !canManage;

  const groups = useMemo(() => groupRoomsByFloor(rooms), [rooms]);

  const openCreate = () => {
    setEditingRoom(null);
    setFormOpen(true);
  };

  useEffect(() => {
    if (searchParams.get("action") !== "create") return;
    if (!writeBlocked) {
      setEditingRoom(null);
      setFormOpen(true);
    }
    const next = new URLSearchParams(searchParams);
    next.delete("action");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, writeBlocked]);

  return (
    <div className="space-y-4">
      <div className="surface-panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
        <div className="min-w-0 flex-1">
          <TextField
            aria-label="Tìm phòng"
            placeholder="Tìm theo số phòng..."
            leftIcon={<Search className="size-4" strokeWidth={1.8} aria-hidden />}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
          />
        </div>
        <Select
          aria-label="Lọc trạng thái phòng"
          className="w-full sm:w-44"
          value={status}
          onChange={(event) => {
            const value = event.target.value;
            setStatus(isRoomStatus(value) ? value : "");
            setPage(1);
          }}
        >
          <option value="">Tất cả trạng thái</option>
          {ROOM_STATUSES.map((item) => (
            <option key={item} value={item}>
              {ROOM_STATUS_META[item].label}
            </option>
          ))}
        </Select>
        {canCreate ? (
          <Button
            className="shrink-0"
            leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
            onClick={openCreate}
            disabled={writeBlocked}
            title={writeBlocked ? writeBlockedHint(locked, canManage) : undefined}
          >
            Thêm phòng
          </Button>
        ) : null}
      </div>

      {writeBlocked ? (
        <p className="rounded-xl border border-border bg-muted px-3.5 py-2.5 text-xs text-muted-foreground">
          {writeBlockedHint(locked, canManage)} Bạn vẫn có thể xem thông tin phòng.
        </p>
      ) : null}

      {roomsQuery.isLoading ? (
        <LoadingBlock label="Đang tải danh sách phòng..." rows={4} />
      ) : roomsQuery.isError ? (
        <ErrorBlock
          error={roomsQuery.error}
          title="Không tải được danh sách phòng"
          onRetry={() => void roomsQuery.refetch()}
          retrying={roomsQuery.isFetching}
        />
      ) : rooms.length === 0 ? (
        search !== "" || status !== "" ? (
          <EmptyState
            icon={<Search className="size-5" strokeWidth={1.8} aria-hidden />}
            title="Không tìm thấy phòng"
            description="Thử từ khóa khác hoặc bỏ lọc trạng thái."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearchInput("");
                  setStatus("");
                }}
              >
                Xóa bộ lọc
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<DoorOpen className="size-5" strokeWidth={1.8} aria-hidden />}
            title="Chưa có phòng nào"
            description="Thêm phòng để bắt đầu cấu hình giá thuê, tài sản và dịch vụ."
            action={
              canCreate ? (
                <Button
                  leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
                  onClick={openCreate}
                  disabled={writeBlocked}
                >
                  Thêm phòng đầu tiên
                </Button>
              ) : undefined
            }
          />
        )
      ) : (
        <>
          <div className="space-y-5">
            {groups.map((group) => (
              <section key={group.key} className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    {group.label}
                  </h3>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {group.rooms.length} phòng
                  </span>
                  <span className="h-px flex-1 bg-border" aria-hidden />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {group.rooms.map((room) => (
                    <RoomCard
                      key={room.id}
                      room={room}
                      canEdit={canEdit && !locked}
                      canDelete={canDelete && !locked}
                      onOpen={() => setDetailRoomId(room.id)}
                      onEdit={() => {
                        setEditingRoom(room);
                        setFormOpen(true);
                      }}
                      onDelete={() => setDeleteTarget(room)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>

          {pagination !== null && pagination.totalPages > 1 ? (
            <Pagination
              page={pagination.page}
              limit={pagination.limit}
              total={pagination.total}
              totalPages={pagination.totalPages}
              itemLabel="phòng"
              onPageChange={setPage}
            />
          ) : null}
        </>
      )}

      <RoomFormModal
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditingRoom(null);
        }}
        room={editingRoom}
        estimatedRoomCount={
          editingRoom === null ? roomCount + 1 : roomCount
        }
        onSubmit={async (input) => {
          await saveRoom.mutateAsync(input);
        }}
      />

      <RoomDetailSheet
        roomId={detailRoomId}
        open={detailRoomId !== null}
        onOpenChange={(open) => {
          if (!open) setDetailRoomId(null);
        }}
        houseId={houseId}
        canManage={canEdit}
        locked={locked}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Xóa phòng ${deleteTarget?.roomNumber ?? ""}?`}
        description="Phòng chỉ xóa được khi chưa có hợp đồng, hóa đơn hoặc dữ liệu liên quan. Hành động này không thể hoàn tác."
        confirmLabel="Xóa phòng"
        variant="destructive"
        loading={deleteRoom.isPending}
        onConfirm={() => {
          if (deleteTarget !== null) deleteRoom.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}

function writeBlockedHint(locked: boolean, canManage: boolean): string {
  if (locked) return "Gói quản lý đang bị khóa nên không thể tạo hoặc sửa phòng.";
  if (!canManage) return "Tài khoản của bạn không có quyền quản lý phòng.";
  return "";
}

interface RoomGroup {
  key: string;
  label: string;
  rooms: Room[];
}

const groupRoomsByFloor = (rooms: Room[]): RoomGroup[] => {
  const sorted = [...rooms].sort((a, b) => {
    const floorA = a.floor ?? Number.MAX_SAFE_INTEGER;
    const floorB = b.floor ?? Number.MAX_SAFE_INTEGER;
    if (floorA !== floorB) return floorA - floorB;
    return a.roomNumber.localeCompare(b.roomNumber, "vi", { numeric: true });
  });

  const groups = new Map<string, RoomGroup>();
  for (const room of sorted) {
    const key = room.floor === null ? "unknown" : String(room.floor);
    const existing = groups.get(key);
    if (existing === undefined) {
      groups.set(key, {
        key,
        label: floorLabel(room.floor),
        rooms: [room],
      });
    } else {
      existing.rooms.push(room);
    }
  }
  return [...groups.values()];
};

function RoomCard({
  room,
  canEdit,
  canDelete,
  onOpen,
  onEdit,
  onDelete,
}: {
  room: Room;
  canEdit: boolean;
  canDelete: boolean;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const meta = ROOM_STATUS_META[room.status];
  return (
    <article className="surface-panel group relative flex flex-col gap-3 p-3.5 transition-shadow hover:shadow-md">
      <button
        type="button"
        onClick={onOpen}
        className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Xem chi tiết phòng ${room.roomNumber}`}
      />
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-sm font-bold text-primary">
            {room.roomNumber}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              Phòng {room.roomNumber}
            </p>
            <p className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
              {floorLabel(room.floor)}
              <span aria-hidden>·</span>
              {propertyTypeLabel(room.propertyType)}
              {room.isListed ? null : (
                <>
                  <span aria-hidden>·</span>
                  <EyeOff className="size-3" strokeWidth={1.9} aria-hidden />
                  Đang ẩn
                </>
              )}
            </p>
          </div>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold",
            STATUS_VARIANT_CLASS[meta.variant],
          )}
        >
          {meta.label}
        </span>
      </div>

      <div className="flex items-end justify-between gap-2">
        <div>
          <p className="text-base font-bold tracking-tight text-foreground tabular-nums">
            {formatMoney(room.priceRoom)}
          </p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Users className="size-3" strokeWidth={1.9} aria-hidden />
              {room.currentPeople}/{room.maxPeople}
            </span>
            {room.area !== null ? <span>{formatCount(room.area)} m²</span> : null}
            <span>Cọc {formatMoney(room.depositAmount)}</span>
          </p>
        </div>
      </div>

      {canEdit || canDelete ? (
        <div className="flex items-center gap-1.5 border-t border-border pt-2.5">
          {canEdit ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onEdit();
              }}
              className="relative z-10 inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Pencil className="size-3" strokeWidth={1.9} aria-hidden />
              Sửa
            </button>
          ) : null}
          {canDelete ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onDelete();
              }}
              className="relative z-10 inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-destructive transition-colors hover:bg-destructive/10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <Trash2 className="size-3" strokeWidth={1.9} aria-hidden />
              Xóa
            </button>
          ) : null}
          <span className="ml-auto text-[11px] font-medium text-primary">
            Xem chi tiết
          </span>
        </div>
      ) : null}
    </article>
  );
}
