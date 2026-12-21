import type { UploadResult } from "@repo/api-client";
import type { AssetConditionStatus, HandoverType } from "@repo/types";
import { Button, Sheet, Textarea, TextField, toast } from "@repo/ui";
import { Select } from "../ui/select";
import { Boxes, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import {
  getActionErrorMessage,
  getErrorMessage,
} from "../../lib/errors";
import { landlordPropertyApi } from "../../lib/landlord-property-api";
import { useContractActions } from "../../hooks/use-contracts";
import { FileUploadField } from "../ui/file-upload-field";
import { HANDOVER_CONDITION_META } from "./contract-badges";

interface ItemRow {
  key: number;
  roomAssetId: number | null;
  itemName: string;
  conditionStatus: AssetConditionStatus;
  note: string;
  photo: UploadResult | null;
}

let nextKey = 1;
const newRow = (): ItemRow => ({
  key: nextKey++,
  roomAssetId: null,
  itemName: "",
  conditionStatus: "good",
  note: "",
  photo: null,
});

export interface HandoverFormSheetProps {
  contractId: number;
  houseId: number;
  roomId: number;
  defaultType: HandoverType;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function HandoverFormSheet({
  contractId,
  houseId,
  roomId,
  defaultType,
  open,
  onOpenChange,
}: HandoverFormSheetProps) {
  const actions = useContractActions(contractId);
  const [type, setType] = useState<HandoverType>(defaultType);
  const [handoverDate, setHandoverDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<ItemRow[]>([]);
  const [assetsLoading, setAssetsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setType(defaultType);
    setHandoverDate(new Date().toISOString().slice(0, 10));
    setNote("");
    setRows([]);
    setErrors({});
  }, [open, defaultType]);

  const updateRow = (key: number, patch: Partial<ItemRow>) => {
    setRows((current) =>
      current.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const loadAssets = async () => {
    setAssetsLoading(true);
    try {
      const assets = await landlordPropertyApi.listRoomAssets(roomId);
      setRows(
        assets.map((asset) => ({
          key: nextKey++,
          roomAssetId: asset.id,
          itemName: asset.name,
          conditionStatus: asset.conditionStatus,
          note: asset.note ?? "",
          photo: null,
        })),
      );
      if (assets.length === 0) {
        toast.info("Phòng chưa khai báo tài sản. Thêm hạng mục thủ công nhé.");
      }
    } catch (error) {
      toast.error(
        getErrorMessage(
          error,
          "Không thể tải tài sản của phòng. Vui lòng thử lại.",
          "Không thể tải tài sản của phòng vì dữ liệu vừa thay đổi ở nơi khác. Vui lòng tải lại trang.",
        ),
      );
    } finally {
      setAssetsLoading(false);
    }
  };

  const submit = async () => {
    const nextErrors: Record<string, string> = {};
    rows.forEach((row, index) => {
      if (row.itemName.trim() === "") {
        nextErrors[`item-${row.key}`] = "Nhập tên hạng mục.";
      }
      if (row.note.length > 255) {
        nextErrors[`note-${row.key}`] = "Ghi chú tối đa 255 ký tự.";
      }
      if (row.key === undefined) {
        nextErrors[`row-${index}`] = "Dữ liệu không hợp lệ.";
      }
    });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    try {
      await actions.createHandover.mutateAsync({
        contractId,
        houseId,
        input: {
          type,
          handoverAt: handoverDate,
          note: note.trim() === "" ? null : note.trim(),
          items:
            rows.length === 0
              ? undefined
              : rows.map((row) => ({
                  roomAssetId: row.roomAssetId,
                  itemName: row.itemName.trim(),
                  conditionStatus: row.conditionStatus,
                  note: row.note.trim() === "" ? null : row.note.trim(),
                  photoMediaId: row.photo?.mediaId ?? null,
                })),
        },
      });
      onOpenChange(false);
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể tạo biên bản bàn giao",
          "hợp đồng hoặc tài sản của phòng",
        ),
      );
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      width="xl"
      title={`Biên bản ${
        type === "move_in" ? "bàn giao nhận phòng" : "bàn giao trả phòng"
      }`}
      description="Ghi lại hiện trạng tài sản tại thời điểm bàn giao. Để trống danh sách để hệ thống tự sao chép từ tài sản của phòng."
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            disabled={actions.createHandover.isPending}
          >
            Huỷ
          </Button>
          <Button
            onClick={() => void submit()}
            loading={actions.createHandover.isPending}
          >
            Tạo biên bản
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Loại bàn giao"
            value={type}
            onChange={(event) => setType(event.target.value as HandoverType)}
          >
            <option value="move_in">Nhận phòng</option>
            <option value="move_out">Trả phòng</option>
          </Select>
          <TextField
            label="Ngày bàn giao"
            type="date"
            value={handoverDate}
            onChange={(event) => setHandoverDate(event.target.value)}
            required
          />
        </div>

        <div className="rounded-xl border border-border">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2.5">
            <div>
              <p className="text-sm font-medium text-foreground">
                Hạng mục bàn giao
              </p>
              <p className="text-xs text-muted-foreground">
                {rows.length} hạng mục
              </p>
            </div>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Boxes />}
                loading={assetsLoading}
                onClick={() => void loadAssets()}
              >
                Lấy tài sản phòng
              </Button>
              <Button
                size="sm"
                variant="ghost"
                leftIcon={<Plus />}
                onClick={() => setRows((current) => [...current, newRow()])}
              >
                Thêm
              </Button>
            </div>
          </div>

          {rows.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted-foreground">
              Chưa có hạng mục. Hệ thống sẽ tự sao chép toàn bộ tài sản của
              phòng nếu bạn để trống.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {rows.map((row) => (
                <li key={row.key} className="space-y-2.5 px-3 py-3">
                  <div className="flex items-start gap-2">
                    <div className="grid flex-1 gap-2 sm:grid-cols-[1fr_150px]">
                      <TextField
                        aria-label="Tên hạng mục"
                        value={row.itemName}
                        onChange={(event) =>
                          updateRow(row.key, { itemName: event.target.value })
                        }
                        error={errors[`item-${row.key}`]}
                        placeholder="Tên hạng mục"
                      />
                      <Select
                        aria-label="Tình trạng"
                        value={row.conditionStatus}
                        onChange={(event) =>
                          updateRow(row.key, {
                            conditionStatus: event.target
                              .value as AssetConditionStatus,
                          })
                        }
                      >
                        {Object.entries(HANDOVER_CONDITION_META).map(
                          ([value, meta]) => (
                            <option key={value} value={value}>
                              {meta.label}
                            </option>
                          ),
                        )}
                      </Select>
                    </div>
                    <button
                      type="button"
                      aria-label="Xoá hạng mục"
                      onClick={() =>
                        setRows((current) =>
                          current.filter((item) => item.key !== row.key),
                        )
                      }
                      className="mt-2 inline-flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden />
                    </button>
                  </div>
                  <TextField
                    aria-label="Ghi chú hạng mục"
                    value={row.note}
                    onChange={(event) =>
                      updateRow(row.key, { note: event.target.value })
                    }
                    error={errors[`note-${row.key}`]}
                    placeholder="Ghi chú hiện trạng (không bắt buộc)"
                    maxLength={255}
                  />
                  <details className="text-xs text-muted-foreground">
                    <summary className="cursor-pointer select-none hover:text-foreground">
                      Ảnh hiện trạng
                    </summary>
                    <div className="mt-2">
                      <FileUploadField
                        label="Ảnh hạng mục"
                        purpose="handover"
                        value={row.photo === null ? [] : [row.photo]}
                        onChange={(value) =>
                          updateRow(row.key, { photo: value[0] ?? null })
                        }
                        accept="image/*"
                        maxSizeMb={10}
                        optional
                      />
                    </div>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Textarea
          label="Ghi chú biên bản"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          maxLength={2000}
          placeholder="Thoả thuận thêm về hiện trạng phòng, chìa khoá, công tơ..."
          optional
        />
      </div>
    </Sheet>
  );
}
