import type { CreateHouseDepositInput } from "@repo/api-client";
import { Button, Modal, TextField } from "@repo/ui";
import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useAvailableHouseRooms } from "../../hooks/use-meter-readings";
import {
  getActionErrorMessage,
  getErrorMessage,
} from "../../lib/errors";
import { Select } from "../ui/select";
import { MoneyText } from "../ui/money-text";

const PHONE_PATTERN = /^(\+84|0)\d{9}$/;

const normalizePhone = (value: string) => value.trim().replace(/[\s.-]/g, "");

export interface CreateHouseDepositDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houseId: number;
  houseName: string;
  onSubmit: (input: CreateHouseDepositInput) => Promise<void>;
}

export function CreateHouseDepositDialog({
  open,
  onOpenChange,
  houseId,
  houseName,
  onSubmit,
}: CreateHouseDepositDialogProps) {
  const roomsQuery = useAvailableHouseRooms(open ? houseId : null);
  const rooms = roomsQuery.data ?? [];
  const [roomId, setRoomId] = useState<number | null>(null);
  const [phone, setPhone] = useState("");
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setRoomId(null);
      setPhone("");
      setFormError(undefined);
      setSubmitting(false);
    }
  }, [open]);

  const selectedRoom = rooms.find((room) => room.id === roomId);

  const handleSubmit = async () => {
    if (selectedRoom === undefined) {
      setFormError("Vui lòng chọn phòng còn trống cần giữ chỗ.");
      return;
    }
    const normalizedPhone = normalizePhone(phone);
    if (!PHONE_PATTERN.test(normalizedPhone)) {
      setFormError("Số điện thoại không hợp lệ. Ví dụ: 0912345678.");
      return;
    }

    setSubmitting(true);
    setFormError(undefined);
    try {
      await onSubmit({ roomId: selectedRoom.id, phone: normalizedPhone });
      onOpenChange(false);
    } catch (submitError) {
      setFormError(
        getActionErrorMessage(
          submitError,
          "Không thể tạo khoản cọc giữ chỗ",
          "phòng hoặc khoản cọc",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!submitting) onOpenChange(next);
      }}
      closeOnBackdrop={!submitting}
      size="lg"
      title="Tạo khoản cọc giữ phòng"
      description={`Chọn phòng còn trống tại ${houseName} và nhập số điện thoại khách thuê để tạo cọc.`}
      footer={
        <>
          <Button
            variant="outline"
            size="md"
            disabled={submitting}
            onClick={() => onOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            size="md"
            loading={submitting}
            disabled={selectedRoom === undefined || roomsQuery.isLoading}
            onClick={() => void handleSubmit()}
          >
            Tạo cọc
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {roomsQuery.isLoading ? (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/20 px-3.5 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            Đang tải danh sách phòng...
          </div>
        ) : roomsQuery.isError ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/30 bg-destructive/5 px-3.5 py-3">
            <p className="text-sm text-destructive">
              {getErrorMessage(
                roomsQuery.error,
                "Không thể tải danh sách phòng. Vui lòng thử lại.",
                "Không thể tải danh sách phòng vì dữ liệu nhà vừa thay đổi ở nơi khác. Vui lòng tải lại trang.",
              )}
            </p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void roomsQuery.refetch()}
            >
              Thử lại
            </Button>
          </div>
        ) : rooms.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-muted/20 px-3.5 py-4 text-sm text-muted-foreground">
            Không có phòng nào đang ở trạng thái trống để tạo cọc.
          </p>
        ) : (
          <Select
            label="Phòng cần giữ chỗ"
            required
            value={selectedRoom === undefined ? "" : String(selectedRoom.id)}
            onChange={(event) => {
              const value = event.target.value;
              setRoomId(value === "" ? null : Number(value));
              if (formError !== undefined) setFormError(undefined);
            }}
            disabled={submitting}
          >
            <option value="">Chọn phòng còn trống</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                Phòng {room.roomNumber}
              </option>
            ))}
          </Select>
        )}

        {selectedRoom !== undefined ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/[0.04] px-3.5 py-3">
            <div>
              <p className="text-sm font-semibold text-foreground">
                Phòng {selectedRoom.roomNumber}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Tiền cọc giữ chỗ theo phòng
              </p>
            </div>
            <MoneyText
              value={selectedRoom.depositAmount}
              tone="deposit"
              className="text-sm font-semibold"
            />
          </div>
        ) : null}

        <TextField
          label="Số điện thoại khách thuê"
          required
          value={phone}
          onChange={(event) => {
            setPhone(event.target.value.slice(0, 20));
            if (formError !== undefined) setFormError(undefined);
          }}
          placeholder="Ví dụ: 0912345678"
          inputMode="tel"
          autoComplete="tel"
          maxLength={20}
          disabled={submitting}
          hint="Khách cần có tài khoản thuê trên hệ thống để nhận cọc."
        />

        {formError !== undefined ? (
          <p className="text-xs font-medium text-destructive" role="alert">
            {formError}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
