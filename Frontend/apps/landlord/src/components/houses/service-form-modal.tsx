import { zodResolver } from "@hookform/resolvers/zod";
import type {
  CreateServiceInput,
  UpdateServiceInput,
} from "@repo/api-client";
import {
  SERVICE_CALC_TYPES,
  type Service,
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
import {
  SERVICE_CALC_TYPE_HINT,
  SERVICE_CALC_TYPE_LABEL,
  sanitizeMoneyInput,
  toMoneyInput,
} from "../../lib/property";

const formSchema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên dịch vụ.").max(100),
  unit: z.string().trim().min(1, "Vui lòng nhập đơn vị.").max(50),
  price: z
    .string()
    .trim()
    .regex(/^\d{1,13}(?:\.\d{1,2})?$/, "Đơn giá không hợp lệ."),
  calcType: z.enum(SERVICE_CALC_TYPES),
  isActive: z.boolean(),
});

type FormValues = z.infer<typeof formSchema>;

const EMPTY_VALUES: FormValues = {
  name: "",
  unit: "",
  price: "",
  calcType: "per_room",
  isActive: true,
};

export interface ServiceFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  service: Service | null;
  onSubmit: (input: CreateServiceInput | UpdateServiceInput) => Promise<void>;
}

export function ServiceFormModal({
  open,
  onOpenChange,
  service,
  onSubmit,
}: ServiceFormModalProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isEdit = service !== null;

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: EMPTY_VALUES,
    mode: "onTouched",
  });

  const { errors } = form.formState;
  const calcType = form.watch("calcType");

  useEffect(() => {
    if (!open) return;
    setSubmitError(null);
    if (service === null) {
      form.reset(EMPTY_VALUES);
      return;
    }
    form.reset({
      name: service.name,
      unit: service.unit,
      price: toMoneyInput(service.price),
      calcType: service.calcType,
      isActive: service.isActive,
    });
  }, [open, service, form]);

  const submit = form.handleSubmit(async (values) => {
    setSubmitError(null);
    const payload = {
      name: values.name.trim(),
      unit: values.unit.trim(),
      price: values.price.trim(),
      calcType: values.calcType,
      isActive: values.isActive,
    };
    try {
      if (service === null) {
        const { isActive: _isActive, ...createInput } = payload;
        await onSubmit(createInput satisfies CreateServiceInput);
      } else {
        await onSubmit(payload satisfies UpdateServiceInput);
      }
    } catch (error) {
      setSubmitError(
        getActionErrorMessage(
          error,
          isEdit ? "Không thể cập nhật dịch vụ" : "Không thể thêm dịch vụ",
          "dịch vụ của nhà",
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
      size="md"
      title={isEdit ? `Sửa dịch vụ ${service.name}` : "Thêm dịch vụ"}
      description="Dịch vụ của nhà được gán cho từng phòng và tính vào hóa đơn hằng tháng."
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
            {isEdit ? "Lưu thay đổi" : "Tạo dịch vụ"}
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
          label="Tên dịch vụ"
          required
          placeholder="Ví dụ: Điện, Nước, Internet"
          error={errors.name?.message}
          disabled={form.formState.isSubmitting}
          {...form.register("name")}
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Đơn giá"
            required
            inputMode="decimal"
            placeholder="3500"
            error={errors.price?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("price", {
              onChange: (event) => {
                form.setValue("price", sanitizeMoneyInput(event.target.value), {
                  shouldDirty: true,
                });
              },
            })}
          />
          <TextField
            label="Đơn vị"
            required
            placeholder="kWh, m³, tháng..."
            error={errors.unit?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("unit")}
          />
        </div>

        <Select
          label="Cách tính"
          hint={SERVICE_CALC_TYPE_HINT[calcType]}
          error={errors.calcType?.message}
          disabled={form.formState.isSubmitting}
          value={calcType}
          onChange={(event) =>
            form.setValue(
              "calcType",
              event.target.value as FormValues["calcType"],
              { shouldDirty: true, shouldValidate: true },
            )
          }
        >
          {SERVICE_CALC_TYPES.map((type) => (
            <option key={type} value={type}>
              {SERVICE_CALC_TYPE_LABEL[type]}
            </option>
          ))}
        </Select>

        {isEdit ? (
          <label className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-3">
            <input
              type="checkbox"
              className="mt-0.5 size-4 rounded border-input accent-[var(--color-primary)]"
              checked={form.watch("isActive")}
              onChange={(event) => {
                form.setValue("isActive", event.target.checked, {
                  shouldDirty: true,
                });
              }}
              disabled={form.formState.isSubmitting}
            />
            <span>
              <span className="block text-sm font-medium text-foreground">
                Đang sử dụng
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Tắt để ngừng gán dịch vụ này cho phòng mới. Hóa đơn đã phát hành
                không bị ảnh hưởng.
              </span>
            </span>
          </label>
        ) : null}
      </form>
    </Modal>
  );
}
