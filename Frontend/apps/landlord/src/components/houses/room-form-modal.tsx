import { zodResolver } from "@hookform/resolvers/zod";
import type { CreateRoomInput, UpdateRoomInput } from "@repo/api-client";
import type { Room } from "@repo/types";
import { Button, Modal, TextField, Textarea } from "@repo/ui";
import { Select } from "../ui/select";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  getActionErrorMessage,
  getFieldErrors,
} from "../../lib/errors";
import { sanitizeMoneyInput, toMoneyInput } from "../../lib/property";
import { SubscriptionFeeEstimate } from "../subscription/subscription-fee-estimate";

const moneyField = z
  .string()
  .trim()
  .regex(/^\d{1,13}(?:\.\d{1,2})?$/, "Số tiền không hợp lệ.");

const optionalMoneyField = z
  .string()
  .trim()
  .regex(/^$|^\d{1,13}(?:\.\d{1,2})?$/, "Số tiền không hợp lệ.");

const formSchema = z.object({
  roomNumber: z.string().trim().min(1, "Vui lòng nhập số phòng.").max(50),
  priceRoom: moneyField,
  depositAmount: optionalMoneyField,
  floor: z
    .string()
    .trim()
    .regex(/^$|^-?\d{1,3}$/, "Tầng phải là số nguyên.")
    .refine(
      (value) =>
        value === "" || (Number(value) >= -128 && Number(value) <= 127),
      "Tầng phải trong khoảng -128 đến 127.",
    ),
  area: z
    .string()
    .trim()
    .regex(/^$|^\d{1,4}(?:\.\d{1,2})?$/, "Diện tích không hợp lệ.")
    .refine((value) => value === "" || Number(value) > 0, "Diện tích phải lớn hơn 0."),
  maxPeople: z
    .string()
    .trim()
    .regex(/^\d{1,3}$/, "Số người tối đa phải là số nguyên.")
    .refine(
      (value) => Number(value) >= 1 && Number(value) <= 255,
      "Số người tối đa phải từ 1 đến 255.",
    ),
  isListed: z.boolean(),
  description: z.string().trim().max(10_000),
});

type FormValues = z.infer<typeof formSchema>;

const EMPTY_VALUES: FormValues = {
  roomNumber: "",
  priceRoom: "",
  depositAmount: "",
  floor: "",
  area: "",
  maxPeople: "1",
  isListed: false,
  description: "",
};

export interface RoomFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room: Room | null;
  estimatedRoomCount: number;
  onSubmit: (input: CreateRoomInput | UpdateRoomInput) => Promise<void>;
}

export function RoomFormModal({
  open,
  onOpenChange,
  room,
  estimatedRoomCount,
  onSubmit,
}: RoomFormModalProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isEdit = room !== null;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: EMPTY_VALUES,
    mode: "onTouched",
  });

  const { errors } = form.formState;

  useEffect(() => {
    if (!open) return;
    setSubmitError(null);
    if (room === null) {
      form.reset(EMPTY_VALUES);
      return;
    }
    form.reset({
      roomNumber: room.roomNumber,
      priceRoom: toMoneyInput(room.priceRoom),
      depositAmount: toMoneyInput(room.depositAmount),
      floor: room.floor === null ? "" : String(room.floor),
      area: room.area === null ? "" : toMoneyInput(room.area),
      maxPeople: String(room.maxPeople),
      isListed: room.isListed,
      description: room.description ?? "",
    });
  }, [open, room, form]);

  const submit = form.handleSubmit(async (values) => {
    setSubmitError(null);
    const base = {
      roomNumber: values.roomNumber.trim(),
      priceRoom: values.priceRoom.trim(),
      depositAmount:
        values.depositAmount.trim() === "" ? "0" : values.depositAmount.trim(),
      floor: values.floor.trim() === "" ? null : Number(values.floor),
      area: values.area.trim() === "" ? null : values.area.trim(),
      maxPeople: Number(values.maxPeople),
      isListed: values.isListed,
      description:
        values.description.trim() === "" ? null : values.description.trim(),
    };

    try {
      if (room === null) {
        await onSubmit(base satisfies CreateRoomInput);
      } else {
        await onSubmit({ ...base, version: room.version } satisfies UpdateRoomInput);
      }
    } catch (error) {
      setSubmitError(
        getActionErrorMessage(
          error,
          isEdit ? "Không thể cập nhật phòng" : "Không thể thêm phòng",
          "phòng hoặc danh sách phòng của nhà",
        ),
      );
      const fieldErrors = getFieldErrors(error);
      for (const [field, message] of Object.entries(fieldErrors)) {
        if (field in EMPTY_VALUES) {
          form.setError(field as keyof FormValues, { message });
        }
      }
    }
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={isEdit ? `Sửa phòng ${room.roomNumber}` : "Thêm phòng"}
      description={
        isEdit
          ? "Thay đổi giá, diện tích hoặc số người tối đa của phòng."
          : "Phòng mới sẽ ở trạng thái còn trống, kế thừa loại nhà và hiển thị theo lựa chọn bên dưới."
      }
      footer={
        <>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={form.formState.isSubmitting}
          >
            Hủy
          </Button>
          <Button
            loading={form.formState.isSubmitting}
            onClick={() => void submit()}
          >
            {isEdit ? "Lưu thay đổi" : "Tạo phòng"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {submitError !== null ? (
          <div
            role="alert"
            className="rounded-xl border border-destructive/25 bg-destructive/[0.04] px-3.5 py-2.5 text-sm text-destructive"
          >
            {submitError}
          </div>
        ) : null}

        <SubscriptionFeeEstimate roomCount={estimatedRoomCount} />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Số phòng"
            required
            placeholder="Ví dụ: 101"
            error={errors.roomNumber?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("roomNumber")}
          />
          <TextField
            label="Tầng"
            optional
            inputMode="numeric"
            placeholder="Ví dụ: 1"
            error={errors.floor?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("floor")}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Giá thuê (đ/tháng)"
            required
            inputMode="decimal"
            placeholder="3500000"
            hint="Chỉ nhập số, tối đa 2 chữ số thập phân."
            error={errors.priceRoom?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("priceRoom", {
              onChange: (event) => {
                form.setValue("priceRoom", sanitizeMoneyInput(event.target.value), {
                  shouldDirty: true,
                });
              },
            })}
          />
          <TextField
            label="Tiền cọc (đ)"
            optional
            inputMode="decimal"
            placeholder="0"
            error={errors.depositAmount?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("depositAmount", {
              onChange: (event) => {
                form.setValue(
                  "depositAmount",
                  sanitizeMoneyInput(event.target.value),
                  { shouldDirty: true },
                );
              },
            })}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Diện tích (m²)"
            optional
            inputMode="decimal"
            placeholder="25"
            error={errors.area?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("area", {
              onChange: (event) => {
                form.setValue("area", sanitizeMoneyInput(event.target.value), {
                  shouldDirty: true,
                });
              },
            })}
          />
          <TextField
            label="Số người tối đa"
            required
            inputMode="numeric"
            placeholder="2"
            error={errors.maxPeople?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("maxPeople", {
              onChange: (event) => {
                form.setValue("maxPeople", event.target.value.replace(/\D/g, ""), {
                  shouldDirty: true,
                });
              },
            })}
          />
        </div>

        <Select
          label="Hiển thị tin"
          value={form.watch("isListed") ? "true" : "false"}
          onChange={(event) => {
            form.setValue("isListed", event.target.value === "true", {
              shouldDirty: true,
            });
          }}
          disabled={form.formState.isSubmitting}
          hint='Phòng mới mặc định tạm ẩn. Phòng chỉ hiển thị với người thuê sau khi bạn gửi duyệt nhà và mua tin đăng ở mục "Tin đăng".'
        >
          <option value="true">Hiển thị với người thuê</option>
          <option value="false">Tạm ẩn (mặc định)</option>
        </Select>

        <Textarea
          label="Mô tả phòng"
          optional
          rows={3}
          placeholder="Nội thất, hướng cửa, ghi chú..."
          error={errors.description?.message}
          disabled={form.formState.isSubmitting}
          {...form.register("description")}
        />
      </form>
    </Modal>
  );
}
