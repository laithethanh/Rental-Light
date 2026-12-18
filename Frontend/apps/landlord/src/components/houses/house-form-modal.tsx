import { zodResolver } from "@hookform/resolvers/zod";
import type { CreateHouseInput, UpdateHouseInput } from "@repo/api-client";
import type { RegionCatalog } from "@repo/types";
import { useQuery } from "@tanstack/react-query";
import { Button, Modal, TextField, Textarea } from "@repo/ui";
import { Select } from "../ui/select";
import { Loader2, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { getErrorMessage, getFieldErrors } from "../../lib/errors";
import { queryKeys } from "../../lib/query-keys";
import { publicApi } from "../../lib/public-api";
import { slugify } from "../../lib/property";
import { SubscriptionFeeEstimate } from "../subscription/subscription-fee-estimate";
import type { House } from "@repo/types";

const slugSchema = z
  .string()
  .trim()
  .min(1, "Vui lòng nhập slug.")
  .max(255)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug chỉ gồm chữ thường, số và dấu gạch ngang.");

const formSchema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên nhà.").max(255),
  slug: slugSchema,
  address: z.string().trim().min(1, "Vui lòng nhập địa chỉ.").max(255),
  provinceName: z.string().trim().min(1, "Vui lòng chọn tỉnh/thành.").max(100),
  wardName: z.string().trim().max(100),
  districtName: z.string().trim().max(100),
  description: z.string().trim().max(10_000),
  rules: z.string().trim().max(10_000),
  parkingInfo: z.string().trim().max(255),
  curfewInfo: z.string().trim().max(255),
});

type FormValues = z.infer<typeof formSchema>;

const EMPTY_VALUES: FormValues = {
  name: "",
  slug: "",
  address: "",
  provinceName: "",
  wardName: "",
  districtName: "",
  description: "",
  rules: "",
  parkingInfo: "",
  curfewInfo: "",
};

const toNullable = (value: string): string | null =>
  value.trim() === "" ? null : value.trim();

export interface HouseFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  house: House | null;
  onSubmit: (input: CreateHouseInput | UpdateHouseInput) => Promise<void>;
}

export function HouseFormModal({
  open,
  onOpenChange,
  house,
  onSubmit,
}: HouseFormModalProps) {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isEdit = house !== null;

  const regionsQuery = useQuery({
    queryKey: queryKeys.regionCatalog(),
    queryFn: () => publicApi.listRegions(),
    staleTime: 60 * 60_000,
    enabled: open,
    retry: false,
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: EMPTY_VALUES,
    mode: "onTouched",
  });

  const { errors } = form.formState;
  const provinceName = form.watch("provinceName");

  const regionCatalog: RegionCatalog | undefined = regionsQuery.data;
  const province = regionCatalog?.provinces.find(
    (item) => item.name === provinceName,
  );

  useEffect(() => {
    if (!open) return;
    setSubmitError(null);
    if (house === null) {
      form.reset(EMPTY_VALUES);
      return;
    }
    form.reset({
      name: house.name,
      slug: house.slug,
      address: house.address,
      provinceName: house.provinceName,
      wardName: house.wardName ?? "",
      districtName: house.districtName ?? "",
      description: house.description ?? "",
      rules: house.rules ?? "",
      parkingInfo: house.parkingInfo ?? "",
      curfewInfo: house.curfewInfo ?? "",
    });
  }, [open, house, form]);

  const submit = form.handleSubmit(async (values) => {
    setSubmitError(null);
    const payload: CreateHouseInput = {
      name: values.name.trim(),
      slug: values.slug.trim(),
      address: values.address.trim(),
      provinceName: values.provinceName.trim(),
      wardName: toNullable(values.wardName),
      districtName: toNullable(values.districtName),
      description: toNullable(values.description),
      rules: toNullable(values.rules),
      parkingInfo: toNullable(values.parkingInfo),
      curfewInfo: toNullable(values.curfewInfo),
    };

    try {
      await onSubmit(payload);
    } catch (error) {
      setSubmitError(getErrorMessage(error));
      const fieldErrors = getFieldErrors(error);
      for (const [field, message] of Object.entries(fieldErrors)) {
        if (field in EMPTY_VALUES) {
          form.setError(field as keyof FormValues, { message });
        }
      }
    }
  });

  const regenerateSlug = () => {
    const name = form.getValues("name");
    if (name.trim() === "") return;
    form.setValue("slug", slugify(name), {
      shouldDirty: true,
      shouldValidate: true,
    });
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="xl"
      title={isEdit ? "Chỉnh sửa nhà trọ" : "Thêm nhà trọ"}
      description={
        isEdit
          ? "Thay đổi nội dung nhà sẽ đưa nhà về trạng thái nháp để duyệt lại."
          : "Nhà mới bắt đầu ở trạng thái nháp. Bạn có thể gửi duyệt sau khi hoàn tất."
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
            {isEdit ? "Lưu thay đổi" : "Tạo nhà"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-6"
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

        <SubscriptionFeeEstimate />

        <section className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Thông tin cơ bản
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Tên và địa chỉ hiển thị với người thuê.
            </p>
          </div>

          <TextField
            label="Tên nhà"
            placeholder="Ví dụ: Nhà trọ Hoa Sen"
            required
            error={errors.name?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("name")}
          />

          <TextField
            label="Slug"
            placeholder="nha-tro-hoa-sen"
            required
            hint="Dùng trong đường dẫn công khai, chỉ chữ thường, số và dấu gạch ngang."
            error={errors.slug?.message}
            disabled={form.formState.isSubmitting}
            rightSlot={
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                leftIcon={
                  <Sparkles className="size-3.5" strokeWidth={1.9} aria-hidden />
                }
                onClick={regenerateSlug}
              >
                Tạo
              </Button>
            }
            {...form.register("slug")}
          />

          <TextField
            label="Địa chỉ"
            placeholder="Số nhà, đường, phường/xã..."
            required
            error={errors.address?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("address")}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <Select
                label="Tỉnh / Thành phố"
                required
                error={errors.provinceName?.message}
                disabled={form.formState.isSubmitting || regionsQuery.isLoading}
                value={provinceName}
                onChange={(event) => {
                  form.setValue("provinceName", event.target.value, {
                    shouldDirty: true,
                    shouldValidate: true,
                  });
                  form.setValue("wardName", "", { shouldDirty: true });
                }}
              >
                <option value="">
                  {regionsQuery.isLoading ? "Đang tải..." : "Chọn tỉnh/thành"}
                </option>
                {regionsQuery.data?.provinces.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </Select>
              {regionsQuery.isError ? (
                <button
                  type="button"
                  className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  onClick={() => void regionsQuery.refetch()}
                >
                  <Loader2 className="size-3.5" strokeWidth={2} aria-hidden />
                  Tải lại danh sách tỉnh/thành
                </button>
              ) : null}
            </div>

            <Select
              label="Phường / Xã"
              optional
              error={errors.wardName?.message}
              disabled={
                form.formState.isSubmitting ||
                province === undefined ||
                province.wards.length === 0
              }
              value={form.watch("wardName")}
              onChange={(event) =>
                form.setValue("wardName", event.target.value, {
                  shouldDirty: true,
                  shouldValidate: true,
                })
              }
            >
              <option value="">
                {province === undefined
                  ? "Chọn tỉnh/thành trước"
                  : province.wards.length === 0
                    ? "Chưa có dữ liệu phường/xã"
                    : "Chọn phường/xã"}
              </option>
              {province?.wards.map((ward) => (
                <option key={ward.name} value={ward.name}>
                  {ward.name}
                </option>
              ))}
            </Select>
          </div>

          <TextField
            label="Quận / Huyện"
            optional
            placeholder="Ví dụ: Quận Cầu Giấy"
            error={errors.districtName?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("districtName")}
          />
        </section>

        <section className="space-y-4 border-t border-border pt-5">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              Mô tả cho người thuê
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Thông tin này xuất hiện trong tin đăng công khai.
            </p>
          </div>

          <Textarea
            label="Mô tả"
            optional
            rows={4}
            placeholder="Giới thiệu không gian, vị trí và điểm nổi bật..."
            error={errors.description?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("description")}
          />

          <Textarea
            label="Nội quy"
            optional
            rows={3}
            placeholder="Giờ giấc, thú nuôi, hút thuốc..."
            error={errors.rules?.message}
            disabled={form.formState.isSubmitting}
            {...form.register("rules")}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Chỗ để xe"
              optional
              placeholder="Ví dụ: Miễn phí, 2 xe/máy"
              error={errors.parkingInfo?.message}
              disabled={form.formState.isSubmitting}
              {...form.register("parkingInfo")}
            />
            <TextField
              label="Giờ đóng cổng"
              optional
              placeholder="Ví dụ: 23:00"
              error={errors.curfewInfo?.message}
              disabled={form.formState.isSubmitting}
              {...form.register("curfewInfo")}
            />
          </div>
        </section>
      </form>
    </Modal>
  );
}
