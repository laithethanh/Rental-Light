import { zodResolver } from "@hookform/resolvers/zod";
import { extractValidationIssues } from "@repo/api-client";
import type { AdminBoostPrice } from "@repo/api-client";
import {
  LISTING_PACKAGE_LIMITS,
  updateBoostPriceFormSchema,
  type UpdateBoostPriceFormValues,
} from "@repo/contracts";
import {
  Button,
  Modal,
  MoneyInput,
  Switch,
  TextField,
  toast,
} from "@repo/ui";
import Decimal from "decimal.js";
import { useId } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  getListingCatalogErrorMessage,
  isListingCatalogConflictError,
  useUpdateBoostPriceMutation,
} from "../../lib/listing-catalog-mutations";

export interface BoostPriceEditDialogProps {
  boostPrice: AdminBoostPrice;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const FIELD_BY_PATH = {
  price: "price",
  durationDays: "durationDays",
  isActive: "isActive",
} as const;

export function BoostPriceEditDialog({
  boostPrice,
  open,
  onOpenChange,
}: BoostPriceEditDialogProps) {
  const formId = useId();
  const mutation = useUpdateBoostPriceMutation();
  const form = useForm<UpdateBoostPriceFormValues>({
    resolver: zodResolver(updateBoostPriceFormSchema),
    defaultValues: {
      price: boostPrice.price ?? "",
      durationDays: String(boostPrice.durationDays),
      isActive: boostPrice.isActive,
    },
    mode: "onTouched",
  });
  const { errors } = form.formState;
  const saving = mutation.isPending;

  const handleOpenChange = (next: boolean) => {
    if (!next && saving) return;
    onOpenChange(next);
  };

  const submit = async (values: UpdateBoostPriceFormValues) => {
    if (saving) return;

    let normalizedPrice: string;

    try {
      normalizedPrice = new Decimal(values.price).toFixed(2);
    } catch {
      form.setError("price", { message: "Số tiền không hợp lệ." });
      return;
    }

    try {
      await mutation.mutateAsync({
        packageId: boostPrice.packageId,
        input: {
          price: normalizedPrice,
          durationDays: Number(values.durationDays),
          isActive: values.isActive,
        },
      });

      toast.success(
        `Đã cập nhật giá đẩy tin cho gói ${boostPrice.packageCode}.`,
      );
      onOpenChange(false);
    } catch (error) {
      let hasFieldIssue = false;

      for (const issue of extractValidationIssues(error)) {
        const field =
          FIELD_BY_PATH[issue.path as keyof typeof FIELD_BY_PATH];

        if (field !== undefined) {
          form.setError(field, { message: issue.message });
          hasFieldIssue = true;
        }
      }

      if (hasFieldIssue) return;

      if (isListingCatalogConflictError(error)) {
        onOpenChange(false);
      }

      toast.error(getListingCatalogErrorMessage(error, "boostPrice"));
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      closeOnBackdrop={!saving}
      size="md"
      title={`Sửa giá đẩy tin ${boostPrice.packageCode}`}
      description={boostPrice.packageName}
      footer={
        <>
          <Button
            variant="outline"
            size="md"
            disabled={saving}
            onClick={() => handleOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="md"
            loading={saving}
          >
            Lưu thay đổi
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={(event) => void form.handleSubmit(submit)(event)}
        className="space-y-4"
        noValidate
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="price"
            render={({ field }) => (
              <MoneyInput
                ref={field.ref}
                name={field.name}
                label="Giá đẩy tin"
                required
                placeholder="80.000"
                hint="Giá hiển thị chưa gồm VAT."
                value={field.value}
                onValueChange={field.onChange}
                onBlur={() => field.onBlur()}
                disabled={saving}
                error={errors.price?.message}
              />
            )}
          />

          <TextField
            label="Số ngày đẩy tin"
            required
            type="number"
            inputMode="numeric"
            min={LISTING_PACKAGE_LIMITS.durationDaysMin}
            max={LISTING_PACKAGE_LIMITS.durationDaysMax}
            step={1}
            placeholder="7"
            disabled={saving}
            error={errors.durationDays?.message}
            {...form.register("durationDays")}
          />

          <div className="rounded-lg border border-border bg-muted/20 px-3.5 py-3 sm:col-span-2">
            <Controller
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <Switch
                  id={`${formId}-is-active`}
                  name={field.name}
                  checked={field.value}
                  onCheckedChange={field.onChange}
                  onBlur={() => field.onBlur()}
                  disabled={saving}
                  label="Đang bán"
                  description="Cho phép chủ trọ mua lượt đẩy tin cho gói này."
                />
              )}
            />
          </div>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Giá mới chỉ áp dụng cho đơn tạo sau; đơn cũ giữ giá đã chốt.
        </p>
      </form>
    </Modal>
  );
}
