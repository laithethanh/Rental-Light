import type {
  CreateRoomAssetInput,
  UpdateRoomAssetInput,
} from "@repo/api-client";
import {
  ASSET_CONDITION_STATUSES,
  type AssetConditionStatus,
  type Room,
  type RoomAsset,
} from "@repo/types";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Modal,
  TextField,
  toast,
} from "@repo/ui";
import { Select } from "../ui/select";
import { PackageSearch, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "../../lib/cn";
import { getErrorMessage, refreshOnConflict } from "../../lib/errors";
import { landlordPropertyApi } from "../../lib/landlord-property-api";
import { ASSET_CONDITION_LABEL, floorLabel } from "../../lib/property";
import { queryKeys } from "../../lib/query-keys";
import { ErrorBlock, LoadingBlock } from "../ui/states";
import { AssetFormModal } from "./asset-form-modal";

const EMPTY_ROOMS: Room[] = [];

const CONDITION_CLASS: Record<AssetConditionStatus, string> = {
  good: "bg-status-green-bg text-status-green-fg",
  damaged: "bg-status-red-bg text-status-red-fg",
  needs_repair: "bg-status-amber-bg text-status-amber-fg",
  missing: "bg-status-gray-bg text-status-gray-fg",
};

export interface AssetsTabProps {
  houseId: number;
  canManage: boolean;
  locked: boolean;
}

interface AssetRow {
  roomId: number;
  roomNumber: string;
  floor: number | null;
  asset: RoomAsset;
}

export function AssetsTab({ houseId, canManage, locked }: AssetsTabProps) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [condition, setCondition] = useState<AssetConditionStatus | "">("");
  const [roomFilter, setRoomFilter] = useState<number | "">("");

  const [formOpen, setFormOpen] = useState(false);
  const [formRoomId, setFormRoomId] = useState<number | "">("");
  const [pickRoomOpen, setPickRoomOpen] = useState(false);
  const [editing, setEditing] = useState<{ roomId: number; asset: RoomAsset } | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<AssetRow | null>(null);

  const writeBlocked = locked || !canManage;

  const roomsQuery = useQuery({
    queryKey: queryKeys.houseRoomList(houseId, { limit: 100 }),
    queryFn: () => landlordPropertyApi.listRooms(houseId, { limit: 100 }),
    staleTime: 30_000,
  });

  const rooms = roomsQuery.data?.data ?? EMPTY_ROOMS;

  const assetQueries = useQueries({
    queries: rooms.map((room) => ({
      queryKey: queryKeys.roomAssets(room.id),
      queryFn: () => landlordPropertyApi.listRoomAssets(room.id),
      staleTime: 15_000,
    })),
  });

  const loading =
    roomsQuery.isLoading ||
    (rooms.length > 0 && assetQueries.some((query) => query.isLoading));
  const hasError =
    roomsQuery.isError || assetQueries.some((query) => query.isError);

  const rows = useMemo<AssetRow[]>(() => {
    const result: AssetRow[] = [];
    rooms.forEach((room, index) => {
      const data = assetQueries[index]?.data ?? [];
      for (const asset of data) {
        result.push({
          roomId: room.id,
          roomNumber: room.roomNumber,
          floor: room.floor,
          asset,
        });
      }
    });
    return result;
  }, [rooms, assetQueries]);

  const filtered = rows.filter((row) => {
    const keyword = search.trim().toLowerCase();
    if (keyword !== "" && !row.asset.name.toLowerCase().includes(keyword)) {
      return false;
    }
    if (condition !== "" && row.asset.conditionStatus !== condition) return false;
    if (roomFilter !== "" && row.roomId !== roomFilter) return false;
    return true;
  });

  const invalidate = async (roomId: number) => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.roomAssets(roomId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.room(roomId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.house(houseId) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.houses() });
  };

  const saveMutation = useMutation({
    mutationFn: async ({
      roomId,
      assetId,
      input,
    }: {
      roomId: number;
      assetId: number | null;
      input: CreateRoomAssetInput | UpdateRoomAssetInput;
    }) => {
      if (assetId === null) {
        return landlordPropertyApi.createRoomAsset(
          roomId,
          input as CreateRoomAssetInput,
        );
      }
      return landlordPropertyApi.updateRoomAsset(roomId, assetId, input);
    },
    onSuccess: async (_, variables) => {
      toast.success(
        editing === null ? "Đã thêm tài sản." : "Đã cập nhật tài sản.",
      );
      setFormOpen(false);
      setEditing(null);
      await invalidate(variables.roomId);
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      const action =
        editing === null ? "Không thể thêm tài sản" : "Không thể cập nhật tài sản";
      toast.error(
        getErrorMessage(
          error,
          `${action}. Vui lòng thử lại.`,
          `${action} vì thông tin phòng hoặc tài sản vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
        ),
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (row: AssetRow) =>
      landlordPropertyApi.deleteRoomAsset(row.roomId, row.asset.id),
    onSuccess: async (_, row) => {
      toast.success("Đã xóa tài sản.");
      setDeleteTarget(null);
      await invalidate(row.roomId);
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, houseId);
      toast.error(
        getErrorMessage(
          error,
          "Không thể xóa tài sản. Vui lòng thử lại.",
          "Không thể xóa tài sản vì thông tin phòng hoặc tài sản vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  const canAdd = canManage && !writeBlocked && rooms.length > 0;

  const startAdd = () => {
    setEditing(null);
    if (roomFilter !== "") {
      setFormRoomId(roomFilter);
      setFormOpen(true);
      return;
    }
    const singleRoom = rooms[0];
    if (rooms.length === 1 && singleRoom !== undefined) {
      setFormRoomId(singleRoom.id);
      setFormOpen(true);
      return;
    }
    setFormRoomId("");
    setPickRoomOpen(true);
  };

  return (
    <div className="space-y-4">
      <div className="surface-panel flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4">
        <div className="min-w-0 flex-1">
          <TextField
            aria-label="Tìm tài sản"
            placeholder="Tìm theo tên tài sản..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <Select
            aria-label="Lọc theo phòng"
            className="w-full sm:w-40"
            value={roomFilter}
            onChange={(event) => {
              const value = Number(event.target.value);
              setRoomFilter(
                event.target.value === "" || !Number.isInteger(value) ? "" : value,
              );
            }}
          >
            <option value="">Tất cả phòng</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                Phòng {room.roomNumber}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Lọc tình trạng"
            className="w-full sm:w-40"
            value={condition}
            onChange={(event) => {
              const value = event.target.value;
              setCondition(
                (ASSET_CONDITION_STATUSES as readonly string[]).includes(value)
                  ? (value as AssetConditionStatus)
                  : "",
              );
            }}
          >
            <option value="">Mọi tình trạng</option>
            {ASSET_CONDITION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {ASSET_CONDITION_LABEL[status]}
              </option>
            ))}
          </Select>
        </div>
        {canManage ? (
          <Button
            className="shrink-0"
            leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
            disabled={!canAdd}
            onClick={startAdd}
          >
            Thêm tài sản
          </Button>
        ) : null}
      </div>

      {writeBlocked ? (
        <p className="rounded-xl border border-border bg-muted px-3.5 py-2.5 text-xs text-muted-foreground">
          {locked
            ? "Gói quản lý đang bị khóa nên không thể thay đổi tài sản."
            : "Bạn không có quyền quản lý tài sản của nhà này."}
        </p>
      ) : null}

      {loading ? (
        <LoadingBlock label="Đang tổng hợp tài sản..." rows={5} />
      ) : hasError ? (
        <ErrorBlock
          error={roomsQuery.error ?? assetQueries.find((query) => query.error)?.error}
          title="Không tải được tài sản của nhà"
          onRetry={() => {
            void roomsQuery.refetch();
            for (const query of assetQueries) void query.refetch();
          }}
          retrying={
            roomsQuery.isFetching ||
            assetQueries.some((query) => query.isFetching)
          }
        />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Wrench className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Chưa có tài sản nào"
          description={
            rooms.length === 0
              ? "Thêm phòng trước, sau đó ghi nhận tài sản bàn giao cho từng phòng."
              : "Ghi nhận thiết bị bàn giao để dễ kiểm kê khi nhận và trả phòng."
          }
          action={
            canAdd ? (
              <Button
                leftIcon={<Plus className="size-4" strokeWidth={2} aria-hidden />}
                onClick={startAdd}
              >
                Thêm tài sản
              </Button>
            ) : undefined
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<PackageSearch className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không có tài sản phù hợp"
          description="Thử bỏ từ khóa hoặc bộ lọc tình trạng."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setSearch("");
                setCondition("");
                setRoomFilter("");
              }}
            >
              Xóa bộ lọc
            </Button>
          }
        />
      ) : (
        <div className="surface-panel overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5 sm:px-5">
            <p className="text-xs text-muted-foreground tabular-nums">
              {filtered.length} tài sản
            </p>
            <p className="text-xs text-muted-foreground">
              {rooms.length} phòng được tổng hợp
            </p>
          </div>
          <ul className="divide-y divide-border">
            {filtered.map((row) => (
              <li
                key={`${row.roomId}-${row.asset.id}`}
                className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:px-5"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <Wrench className="size-3.5" strokeWidth={1.9} aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-foreground">
                    {row.asset.name}
                    <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                      ×{row.asset.quantity}
                    </span>
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    Phòng {row.roomNumber} · {floorLabel(row.floor)}
                    {row.asset.note !== null ? ` · ${row.asset.note}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                      CONDITION_CLASS[row.asset.conditionStatus],
                    )}
                  >
                    {ASSET_CONDITION_LABEL[row.asset.conditionStatus]}
                  </span>
                  {canManage ? (
                    <>
                      <button
                        type="button"
                        disabled={writeBlocked}
                        onClick={() => {
                          setEditing({ roomId: row.roomId, asset: row.asset });
                          setFormRoomId(row.roomId);
                          setFormOpen(true);
                        }}
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
                        aria-label="Sửa tài sản"
                      >
                        <Pencil className="size-3.5" strokeWidth={1.9} aria-hidden />
                      </button>
                      <button
                        type="button"
                        disabled={writeBlocked}
                        onClick={() => setDeleteTarget(row)}
                        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50"
                        aria-label="Xóa tài sản"
                      >
                        <Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden />
                      </button>
                    </>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Modal
        open={pickRoomOpen}
        onOpenChange={setPickRoomOpen}
        size="sm"
        title="Chọn phòng"
        description="Tài sản được ghi nhận theo từng phòng."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setPickRoomOpen(false)}
            >
              Hủy
            </Button>
            <Button
              disabled={formRoomId === ""}
              onClick={() => {
                setPickRoomOpen(false);
                setFormOpen(true);
              }}
            >
              Tiếp tục
            </Button>
          </>
        }
      >
        <Select
          label="Phòng"
          value={formRoomId}
          onChange={(event) => {
            const value = Number(event.target.value);
            setFormRoomId(
              event.target.value === "" || !Number.isInteger(value) ? "" : value,
            );
          }}
        >
          <option value="">Chọn phòng</option>
          {rooms.map((room) => (
            <option key={room.id} value={room.id}>
              Phòng {room.roomNumber} · {floorLabel(room.floor)}
            </option>
          ))}
        </Select>
      </Modal>
      <AssetFormModal
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) {
            setEditing(null);
          }
        }}
        asset={editing?.asset ?? null}
        onSubmit={async (input) => {
          const roomId = editing?.roomId ?? formRoomId;
          if (roomId === "") {
            throw new Error("Vui lòng chọn phòng.");
          }
          await saveMutation.mutateAsync({
            roomId,
            assetId: editing?.asset.id ?? null,
            input,
          });
        }}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title={`Xóa tài sản ${deleteTarget?.asset.name ?? ""}?`}
        description="Tài sản sẽ bị xóa khỏi biên bản bàn giao của phòng."
        confirmLabel="Xóa"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => {
          if (deleteTarget !== null) deleteMutation.mutate(deleteTarget);
        }}
      />
    </div>
  );
}
