import { zodResolver } from "@hookform/resolvers/zod";
import type { UploadResult, UpsertIdentityInput } from "@repo/api-client";
import {
  dateOnlySchema,
  idCardNumberSchema,
  normalizeIdCardNumber,
} from "@repo/contracts";
import type { IdentityInfo } from "@repo/types";
import { Button, DateField, Textarea, TextField } from "@repo/ui";
import { Select } from "../ui/select";
import { CreditCard, Lock, Pencil, Save, ShieldCheck, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { displayOrDash, formatDateValue } from "../../lib/format";
import { IdentityImageSlot, SignedMediaImage } from "./identity-image-slot";

const identityFormSchema = z.object({
  idCardNumber: idCardNumberSchema,
  idCardIssuedDate: z.union([dateOnlySchema, z.literal("")]),
  idCardIssuedPlace: z
    .string()
    .trim()
    .max(255, "Nơi cấp không được vượt quá 255 ký tự."),
  dateOfBirth: z.union([dateOnlySchema, z.literal("")]),
  gender: z.enum(["male", "female", "other"]).or(z.literal("")),
  hometown: z.string().trim().max(255, "Quê quán không được vượt quá 255 ký tự."),
  permanentAddress: z
    .string()
    .trim()
    .max(500, "Địa chỉ thường trú không được vượt quá 500 ký tự."),
});

type IdentityFormValues = z.infer<typeof identityFormSchema>;

const GENDER_LABELS: Record<string, string> = {
  male: "Nam",
  female: "Nữ",
  other: "Khác",
};

const today = () => new Date().toISOString().slice(0, 10);

export interface IdentityCardProps {
  identity: IdentityInfo | null;
  editing: boolean;
  canEdit: boolean;
  canUpdate: boolean;
  lockedReason: "approved" | "suspended" | null;
  saving: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  onEdit: () => void;
  onCancel: () => void;
  onSave: (input: UpsertIdentityInput) => void;
}

export function IdentityCard({
  identity,
  editing,
  canEdit,
  canUpdate,
  lockedReason,
  saving,
  error,
  fieldErrors,
  onEdit,
  onCancel,
  onSave,
}: IdentityCardProps) {
  const [frontUploaded, setFrontUploaded] = useState<UploadResult | null>(null);
  const [backUploaded, setBackUploaded] = useState<UploadResult | null>(null);
  const [mediaErrors, setMediaErrors] = useState<{
    front?: string;
    back?: string;
  }>({});

  const form = useForm<IdentityFormValues>({
    resolver: zodResolver(identityFormSchema),
    defaultValues: {
      idCardNumber: "",
      idCardIssuedDate: identity?.idCardIssuedDate ?? "",
      idCardIssuedPlace: identity?.idCardIssuedPlace ?? "",
      dateOfBirth: identity?.dateOfBirth ?? "",
      gender: identity?.gender ?? "",
      hometown: identity?.hometown ?? "",
      permanentAddress: identity?.permanentAddress ?? "",
    },
    mode: "onTouched",
  });

  const { errors, isDirty } = form.formState;

  useEffect(() => {
    if (!editing) return;

    setFrontUploaded(null);
    setBackUploaded(null);
    setMediaErrors({});
    form.reset({
      idCardNumber: "",
      idCardIssuedDate: identity?.idCardIssuedDate ?? "",
      idCardIssuedPlace: identity?.idCardIssuedPlace ?? "",
      dateOfBirth: identity?.dateOfBirth ?? "",
      gender: identity?.gender ?? "",
      hometown: identity?.hometown ?? "",
      permanentAddress: identity?.permanentAddress ?? "",
    });
    // Chỉ nạp lại biểu mẫu khi bắt đầu chỉnh sửa để không xoá dữ liệu đang nhập
    // khi truy vấn nền làm mới `identity`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, form]);

  useEffect(() => {
    const paths = [
      "idCardNumber",
      "idCardIssuedDate",
      "idCardIssuedPlace",
      "dateOfBirth",
      "gender",
      "hometown",
      "permanentAddress",
    ] as const;

    for (const path of paths) {
      const message = fieldErrors[path];
      if (message !== undefined) {
        form.setError(path, { message });
      }
    }
  }, [fieldErrors, form]);

  const frontMediaId = frontUploaded?.mediaId ?? identity?.idCardFrontMediaId ?? null;
  const backMediaId = backUploaded?.mediaId ?? identity?.idCardBackMediaId ?? null;

  const submit = form.handleSubmit((values) => {
    const nextMediaErrors: { front?: string; back?: string } = {};
    if (frontMediaId === null) {
      nextMediaErrors.front = "Vui lòng tải ảnh mặt trước CCCD.";
    }
    if (backMediaId === null) {
      nextMediaErrors.back = "Vui lòng tải ảnh mặt sau CCCD.";
    }
    if (frontMediaId !== null && frontMediaId === backMediaId) {
      nextMediaErrors.back = "Ảnh mặt trước và mặt sau phải là hai tệp khác nhau.";
    }
    setMediaErrors(nextMediaErrors);
    if (
      Object.keys(nextMediaErrors).length > 0 ||
      frontMediaId === null ||
      backMediaId === null
    ) {
      return;
    }

    const emptyToNull = (value: string): string | null =>
      value.trim() === "" ? null : value.trim();

    onSave({
      idCardNumber: normalizeIdCardNumber(values.idCardNumber),
      idCardIssuedDate: emptyToNull(values.idCardIssuedDate),
      idCardIssuedPlace: emptyToNull(values.idCardIssuedPlace),
      dateOfBirth: emptyToNull(values.dateOfBirth),
      gender: values.gender === "" ? null : values.gender,
      hometown: emptyToNull(values.hometown),
      permanentAddress: emptyToNull(values.permanentAddress),
      idCardFrontMediaId: frontMediaId,
      idCardBackMediaId: backMediaId,
    });
  });

  const complete = identity?.isComplete === true;

  return (
    <section className="surface-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
            <CreditCard className="size-4.5" strokeWidth={1.9} aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">
              Xác minh danh tính (CCCD)
            </h2>
            <p className="text-xs text-muted-foreground">
              Thông tin và ảnh căn cước công dân
            </p>
          </div>
        </div>
        <span
          className={
            complete
              ? "inline-flex items-center gap-1 rounded-full bg-status-green-bg px-2.5 py-0.5 text-xs font-medium text-status-green-fg"
              : "inline-flex items-center gap-1 rounded-full bg-status-gray-bg px-2.5 py-0.5 text-xs font-medium text-status-gray-fg"
          }
        >
          <ShieldCheck className="size-3.5" strokeWidth={2} aria-hidden />
          {complete ? "Đã đủ thông tin" : "Chưa hoàn tất"}
        </span>
      </div>

      {!editing ? (
        <div className="space-y-4 px-4 py-4 sm:px-5">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <InfoRow label="Số CCCD" value={identity?.idCardNumberMasked ?? null} mono />
            <InfoRow
              label="Ngày cấp"
              value={
                identity?.idCardIssuedDate
                  ? formatDateValue(identity.idCardIssuedDate)
                  : null
              }
            />
            <InfoRow label="Nơi cấp" value={identity?.idCardIssuedPlace ?? null} />
            <InfoRow
              label="Ngày sinh"
              value={identity?.dateOfBirth ? formatDateValue(identity.dateOfBirth) : null}
            />
            <InfoRow
              label="Giới tính"
              value={
                identity?.gender
                  ? (GENDER_LABELS[identity.gender] ?? identity.gender)
                  : null
              }
            />
            <InfoRow label="Quê quán" value={identity?.hometown ?? null} />
            <InfoRow
              label="Địa chỉ thường trú"
              value={identity?.permanentAddress ?? null}
              className="sm:col-span-2"
            />
          </dl>

          <div className="grid gap-3 sm:grid-cols-2">
            <figure>
              <SignedMediaImage
                mediaId={identity?.idCardFrontMediaId ?? null}
                alt="Ảnh mặt trước CCCD"
                className="aspect-[8/5] w-full"
              />
              <figcaption className="mt-1.5 text-xs text-muted-foreground">
                Mặt trước
              </figcaption>
            </figure>
            <figure>
              <SignedMediaImage
                mediaId={identity?.idCardBackMediaId ?? null}
                alt="Ảnh mặt sau CCCD"
                className="aspect-[8/5] w-full"
              />
              <figcaption className="mt-1.5 text-xs text-muted-foreground">
                Mặt sau
              </figcaption>
            </figure>
          </div>

          {lockedReason !== null ? (
            <p className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
              <Lock className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
              {lockedReason === "approved"
                ? "Thông tin định danh đã được xác minh nên chỉ được xem. Nếu cần thay đổi, vui lòng liên hệ quản trị viên."
                : "Tài khoản đang bị tạm ngưng nên thông tin định danh chỉ được xem."}
            </p>
          ) : null}

          {canEdit ? (
            <div className="flex justify-end border-t border-border pt-3">
              <Button
                variant="outline"
                leftIcon={<Pencil className="size-4" strokeWidth={1.9} aria-hidden />}
                onClick={onEdit}
              >
                Cập nhật thông tin
              </Button>
            </div>
          ) : null}
        </div>
      ) : (
        <form className="space-y-4 px-4 py-4 sm:px-5" onSubmit={submit} noValidate>
          <div className="rounded-xl border border-primary/20 bg-primary/[0.04] px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
            {identity?.idCardNumberMasked !== null &&
            identity?.idCardNumberMasked !== undefined
              ? `Số CCCD hiện tại: ${identity.idCardNumberMasked}. Vì lý do bảo mật, vui lòng nhập lại đầy đủ số CCCD khi cập nhật.`
              : "Nhập thông tin đúng như trên căn cước công dân. Ảnh cần rõ nét, không chói sáng."}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Số CCCD"
              required
              inputMode="numeric"
              autoComplete="off"
              placeholder="9 hoặc 12 chữ số"
              disabled={saving}
              error={errors.idCardNumber?.message}
              {...form.register("idCardNumber")}
            />
            <Controller
              control={form.control}
              name="idCardIssuedDate"
              render={({ field }) => (
                <DateField
                  label="Ngày cấp"
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  max={today()}
                  disabled={saving}
                  error={errors.idCardIssuedDate?.message}
                />
              )}
            />
            <TextField
              label="Nơi cấp"
              placeholder="VD: Cục Cảnh sát QLHC về TTXH"
              disabled={saving}
              error={errors.idCardIssuedPlace?.message}
              {...form.register("idCardIssuedPlace")}
            />
            <Controller
              control={form.control}
              name="dateOfBirth"
              render={({ field }) => (
                <DateField
                  label="Ngày sinh"
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  max={today()}
                  disabled={saving}
                  error={errors.dateOfBirth?.message}
                />
              )}
            />
            <Select
              label="Giới tính"
              disabled={saving}
              error={errors.gender?.message}
              value={form.watch("gender")}
              onChange={(event) =>
                form.setValue(
                  "gender",
                  event.target.value as IdentityFormValues["gender"],
                  { shouldDirty: true, shouldValidate: true },
                )
              }
            >
              <option value="">Chưa chọn</option>
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
              <option value="other">Khác</option>
            </Select>
            <TextField
              label="Quê quán"
              placeholder="VD: Nam Định"
              disabled={saving}
              error={errors.hometown?.message}
              {...form.register("hometown")}
            />
            <Textarea
              label="Địa chỉ thường trú"
              className="min-h-20 sm:col-span-2"
              placeholder="Số nhà, đường, xã/phường, quận/huyện, tỉnh/thành phố"
              disabled={saving}
              error={errors.permanentAddress?.message}
              {...form.register("permanentAddress")}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <IdentityImageSlot
                label="Ảnh mặt trước"
                mediaId={identity?.idCardFrontMediaId ?? null}
                uploaded={frontUploaded}
                disabled={saving}
                invalid={mediaErrors.front !== undefined}
                hint="Chụp thẳng, đủ 4 góc, không che thông tin."
                onUploaded={(result) => {
                  setFrontUploaded(result);
                  setMediaErrors((current) => ({ ...current, front: undefined }));
                }}
                onRemoveUploaded={() => setFrontUploaded(null)}
              />
              {mediaErrors.front !== undefined ? (
                <p role="alert" className="mt-1 text-xs font-medium text-destructive">
                  {mediaErrors.front}
                </p>
              ) : null}
            </div>
            <div>
              <IdentityImageSlot
                label="Ảnh mặt sau"
                mediaId={identity?.idCardBackMediaId ?? null}
                uploaded={backUploaded}
                disabled={saving}
                invalid={mediaErrors.back !== undefined}
                hint="Ảnh mặt sau có mã vạch/QR và ngày cấp."
                onUploaded={(result) => {
                  setBackUploaded(result);
                  setMediaErrors((current) => ({ ...current, back: undefined }));
                }}
                onRemoveUploaded={() => setBackUploaded(null)}
              />
              {mediaErrors.back !== undefined ? (
                <p role="alert" className="mt-1 text-xs font-medium text-destructive">
                  {mediaErrors.back}
                </p>
              ) : null}
            </div>
          </div>

          <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            <Lock className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
            Ảnh CCCD là tệp riêng tư, chỉ hiển thị cho bạn và quản trị viên qua liên kết
            có thời hạn.
          </p>

          {error !== null ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}

          {canUpdate ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <p className="text-xs text-muted-foreground">
                {isDirty || frontUploaded !== null || backUploaded !== null
                  ? "Bạn có thay đổi chưa lưu."
                  : "Thông tin đã được đồng bộ."}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  leftIcon={<X className="size-4" strokeWidth={1.9} aria-hidden />}
                  onClick={() => {
                    setFrontUploaded(null);
                    setBackUploaded(null);
                    setMediaErrors({});
                    form.reset();
                    onCancel();
                  }}
                >
                  Hủy
                </Button>
                <Button
                  type="submit"
                  loading={saving}
                  leftIcon={<Save className="size-4" strokeWidth={1.9} aria-hidden />}
                >
                  Lưu thông tin
                </Button>
              </div>
            </div>
          ) : null}
        </form>
      )}
    </section>
  );
}

function InfoRow({
  label,
  value,
  mono = false,
  className,
}: {
  label: string;
  value: string | null;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={
          mono
            ? "mt-0.5 font-mono text-sm font-medium tracking-wide text-foreground"
            : "mt-0.5 text-sm font-medium text-foreground"
        }
      >
        {displayOrDash(value)}
      </dd>
    </div>
  );
}
