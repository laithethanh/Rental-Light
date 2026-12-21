import { zodResolver } from "@hookform/resolvers/zod";
import type {
  CreateRoomAssetInput,
  UpdateRoomAssetInput,
} from "@repo/api-client";
import {
  ASSET_CONDITION_STATUSES,
  type RoomAsset,
} from "@repo/types";
import { Button, Modal, TextField } from "@repo/ui";
import { Select } from "../ui/select";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  getActionErrorMessage,
  getFieldErrors,
} from "../../lib/errors";
import { ASSET_CONDITION_LABEL } from "../../lib/property";

const formSchema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên tài sản.").max(100),
  quantity: z
    .string()
    .trim()
    .regex(/^\d{1,5}$/, "Số lượng phải là số nguyên.")
    .refine(
      (value) => Number(value) >= 1 && Number(value) <= 65535,
      "Số lượng phải từ 1 đến 65535.",
    ),
  conditionStatus: z.enum(ASSET_CONDITION_STATUSES),
  note: z.string().trim().max(255),
});

type FormValues = z.infer<typeof formSchema>;

const EMPTY_VALUES: FormValues = {
  name: "",
  quantity: "1",
  conditionStatus: "good",
  note: "",
};

export interface AssetFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  asset: RoomAsset | null;
  onSubmit: (
    input: CreateRoomAssetInput | UpdateRoomAssetInput,
  ) => Promise<void>;
}

export function AssetFormModal({
  open,
  onOpenChange,
  asset,
  onSubmit,
}: AssetFormModalProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isEdit = asset !== null;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: EMPTY_VALUES,
    mode: "onTouched",
  });

  const { errors } = form.formState;

  useEffect(() => {
    if (!open) return;
    setSubmitError(null);
    if (asset === null) {
      form.reset(EMPTY_VALUES);
      return;
    }
    form.reset({
      name: asset.name,
      quantity: String(asset.quantity),
      conditionStatus: asset.conditionStatus,
      note: asset.note ?? "",
    });
  }, [open, asset, form]);

  const submit = form.handleSubmit(async (values) => {
    setSubmitError(null);
    const payload: CreateRoomAssetInput = {
      name: values.name.trim(),
      quantity: Number(values.quantity),
      conditionStatus: values.conditionStatus,
      note: values.note.trim() === "" ? null : values.note.trim(),
    };
    try {
      await onSubmit(payload);
    } catch (error) {
      setSubmitError(
        getActionErrorMessage(
          error,
          isEdit ? "Không thể cập nhật tài sản" : "Không thể thêm tài sản",
          "tài sản của phòng",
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
      size="sm"
      title={isEdit ? "Sửa tài sản" : "Thêm tài sản"}
      description="Tài sản được bàn giao kèm phòng và dùng khi kiểm kê."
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
            {isEdit ? "Lưu" : "Thêm tài sản"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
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

        <TextField
          label="Tên tài sản"
          required
          placeholder="Ví dụ: Máy lạnh"
          error={errors.name?.message}
          disabled={form.formState.isSubmitting}
          {...form.register("name")}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Số lượng"
            required
            inputMode="numeric"
            error={errors.quantity?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("quantity", {
              onChange: (event) => {
                form.setValue("quantity", event.target.value.replace(/\D/g, ""), {
                  shouldDirty: true,
                });
              },
            })}
          />
          <Select
            label="Tình trạng"
            error={errors.conditionStatus?.message}
            disabled={form.formState.isSubmitting}
            value={form.watch("conditionStatus")}
            onChange={(event) =>
              form.setValue(
                "conditionStatus",
                event.target.value as FormValues["conditionStatus"],
                { shouldDirty: true, shouldValidate: true },
              )
            }
          >
            {ASSET_CONDITION_STATUSES.map((status) => (
              <option key={status} value={status}>
                {ASSET_CONDITION_LABEL[status]}
              </option>
            ))}
          </Select>
        </div>

        <TextField
          label="Ghi chú"
          optional
          placeholder="Ví dụ: Điều khiển để trong tủ"
          error={errors.note?.message}
          disabled={form.formState.isSubmitting}
          {...form.register("note")}
        />
      </form>
    </Modal>
  );
}
