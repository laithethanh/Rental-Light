import { zodResolver } from "@hookform/resolvers/zod";
import { extractValidationIssues } from "@repo/api-client";
import type { AdminListingPackage } from "@repo/api-client";
import {
  LISTING_PACKAGE_LIMITS,
  updateListingPackageFormSchema,
  type UpdateListingPackageFormValues,
} from "@repo/contracts";
import { LISTING_CATEGORY_META } from "@repo/formatters";
import type { ListingCategory } from "@repo/types";
import {
  Button,
  Modal,
  MoneyInput,
  Select,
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
  useUpdateAdminPackageMutation,
} from "../../lib/listing-catalog-mutations";

export interface PackageEditDialogProps {
  pkg: AdminListingPackage;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const FIELD_BY_PATH = {
  name: "name",
  tier: "tier",
  category: "category",
  durationDays: "durationDays",
  price: "price",
  isActive: "isActive",
  sortOrder: "sortOrder",
} as const;

const isListingCategory = (value: string | null): value is ListingCategory =>
  value !== null &&
  LISTING_CATEGORY_META.some((item) => item.value === value);

export function PackageEditDialog({
  pkg,
  open,
  onOpenChange,
}: PackageEditDialogProps) {
  const formId = useId();
  const mutation = useUpdateAdminPackageMutation();
  const form = useForm<UpdateListingPackageFormValues>({
    resolver: zodResolver(updateListingPackageFormSchema),
    defaultValues: {
      name: pkg.name,
      tier: pkg.tier,
      category: isListingCategory(pkg.category) ? pkg.category : null,
      durationDays: String(pkg.durationDays),
      price: pkg.price,
      isActive: pkg.isActive,
      sortOrder: String(pkg.sortOrder),
    },
    mode: "onTouched",
  });
  const { errors } = form.formState;
  const saving = mutation.isPending;

  const handleOpenChange = (next: boolean) => {
    if (!next && saving) return;
    onOpenChange(next);
  };

  const submit = async (values: UpdateListingPackageFormValues) => {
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
        packageId: pkg.id,
        input: {
          name: values.name.trim(),
          tier: values.tier,
          category: values.category,
          durationDays: Number(values.durationDays),
          price: normalizedPrice,
          isActive: values.isActive,
          sortOrder: Number(values.sortOrder),
        },
      });

      toast.success(`Đã cập nhật gói ${pkg.code}.`);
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

      toast.error(getListingCatalogErrorMessage(error, "package"));
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      closeOnBackdrop={!saving}
      size="lg"
      title={`Sửa gói ${pkg.code}`}
      description="Cập nhật thông tin bán gói đăng tin. Mã gói không thay đổi."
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
          <TextField
            label="Tên gói"
            required
            disabled={saving}
            error={errors.name?.message}
            className="sm:col-span-2"
            {...form.register("name")}
          />

          <Select
            label="Hạng gói"
            required
            disabled={saving}
            error={errors.tier?.message}
            {...form.register("tier")}
          >
            <option value="normal">Thường</option>
            <option value="vip">VIP</option>
          </Select>

          <Controller
            control={form.control}
            name="category"
            render={({ field }) => (
              <Select
                ref={field.ref}
                name={field.name}
                label="Danh mục"
                disabled={saving}
                error={errors.category?.message}
                value={field.value ?? ""}
                onBlur={field.onBlur}
                onChange={(event) =>
                  field.onChange(
                    event.target.value === ""
                      ? null
                      : (event.target.value as ListingCategory),
                  )
                }
              >
                <option value="">Tất cả danh mục</option>
                {LISTING_CATEGORY_META.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            )}
          />

          <TextField
            label="Thời hạn (ngày)"
            required
            type="number"
            inputMode="numeric"
            min={LISTING_PACKAGE_LIMITS.durationDaysMin}
            max={LISTING_PACKAGE_LIMITS.durationDaysMax}
            step={1}
            placeholder="30"
            disabled={saving}
            error={errors.durationDays?.message}
            {...form.register("durationDays")}
          />

          <Controller
            control={form.control}
            name="price"
            render={({ field }) => (
              <MoneyInput
                ref={field.ref}
                name={field.name}
                label="Giá gói"
                required
                placeholder="150.000"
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
            label="Thứ tự hiển thị"
            required
            type="number"
            inputMode="numeric"
            min={LISTING_PACKAGE_LIMITS.sortOrderMin}
            max={LISTING_PACKAGE_LIMITS.sortOrderMax}
            step={1}
            placeholder="0"
            disabled={saving}
            error={errors.sortOrder?.message}
            className="sm:col-span-2"
            {...form.register("sortOrder")}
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
                  description="Cho phép chủ trọ nhìn thấy và mua gói này."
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
