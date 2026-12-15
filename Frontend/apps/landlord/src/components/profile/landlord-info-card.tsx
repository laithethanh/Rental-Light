import { zodResolver } from "@hookform/resolvers/zod";
import { displayNameSchema, taxCodeSchema } from "@repo/contracts";
import type { LandlordKycStatus, LandlordProfile } from "@repo/types";
import { Button, TextField } from "@repo/ui";
import { Building2, Info, Lock, Percent, Save } from "lucide-react";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { cn } from "../../lib/cn";
import { formatDecimalValue } from "../../lib/format";

const formSchema = z.object({
  displayName: displayNameSchema,
  taxCode: z.union([taxCodeSchema, z.literal("")]),
});

type FormValues = z.infer<typeof formSchema>;

export interface LandlordInfoValues {
  displayName: string;
  taxCode: string | null;
}

export interface LandlordInfoCardProps {
  profile: LandlordProfile | null;
  fallbackDisplayName: string;
  canUpdate: boolean;
  kycStatus: LandlordKycStatus | null;
  saving: boolean;
  error: string | null;
  fieldErrors: Record<string, string>;
  applicationBlocked?: boolean;
  applicationBlockedHint?: string;
  onSave: (values: LandlordInfoValues) => void;
}

export function LandlordInfoCard({
  profile,
  fallbackDisplayName,
  canUpdate,
  kycStatus,
  saving,
  error,
  fieldErrors,
  applicationBlocked = false,
  applicationBlockedHint,
  onSave,
}: LandlordInfoCardProps) {
  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      displayName: profile?.displayName ?? fallbackDisplayName,
      taxCode: profile?.taxCode ?? "",
    },
    mode: "onTouched",
  });

  const { errors, isDirty } = form.formState;
  const suspended = kycStatus === "suspended";
  const readOnly = !canUpdate || suspended;
  const approved = kycStatus === "approved";

  useEffect(() => {
    form.reset({
      displayName: profile?.displayName ?? fallbackDisplayName,
      taxCode: profile?.taxCode ?? "",
    });
  }, [form, profile?.displayName, profile?.taxCode, fallbackDisplayName]);

  useEffect(() => {
    if (fieldErrors.displayName !== undefined) {
      form.setError("displayName", { message: fieldErrors.displayName });
    }
    if (fieldErrors.taxCode !== undefined) {
      form.setError("taxCode", { message: fieldErrors.taxCode });
    }
  }, [fieldErrors.displayName, fieldErrors.taxCode, form]);

  const submit = form.handleSubmit((values) => {
    const taxCode = values.taxCode.trim();
    onSave({
      displayName: values.displayName.trim(),
      taxCode: taxCode === "" ? null : taxCode,
    });
  });

  return (
    <section className="surface-panel">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
            <Building2 className="size-4.5" strokeWidth={1.9} aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">
              Thông tin chủ trọ
            </h2>
            <p className="text-xs text-muted-foreground">
              Tên hiển thị và mã số thuế dùng trên hồ sơ, hợp đồng
            </p>
          </div>
        </div>
        {profile?.commissionPercent !== null && profile?.commissionPercent !== undefined ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
            <Percent className="size-3.5" strokeWidth={1.9} aria-hidden />
            Hoa hồng {formatDecimalValue(profile.commissionPercent, 2)}%
          </span>
        ) : null}
      </div>

      <form className="space-y-4 px-4 py-4 sm:px-5" onSubmit={submit} noValidate>
        {suspended ? (
          <div className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/[0.06] px-3 py-2.5 text-xs leading-relaxed text-destructive">
            <Lock className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
            <span>
              Tài khoản đang bị tạm ngưng nên thông tin hồ sơ chỉ được xem. Liên hệ
              quản trị viên để được hỗ trợ.
            </span>
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tên hiển thị"
            placeholder="VD: Nguyễn Văn A"
            required
            disabled={readOnly}
            error={errors.displayName?.message}
            hint="Tên này hiển thị với người thuê trên tin đăng và hợp đồng."
            {...form.register("displayName")}
          />
          <TextField
            label="Mã số thuế"
            optional
            inputMode="numeric"
            placeholder="10 hoặc 13 chữ số"
            disabled={readOnly}
            error={errors.taxCode?.message}
            hint="Không bắt buộc. Dùng khi xuất hóa đơn cho người thuê."
            {...form.register("taxCode")}
          />
        </div>

        {approved && isDirty ? (
          <div className="flex items-start gap-2 rounded-xl border border-status-yellow-fg/30 bg-status-yellow-bg/60 px-3 py-2.5 text-xs leading-relaxed text-status-yellow-fg">
            <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
            <span>
              Hồ sơ đang được xác minh. Khi lưu thay đổi, hồ sơ sẽ chuyển về trạng thái
              chờ duyệt và các tin đăng đang công khai sẽ tạm ẩn cho đến khi được duyệt
              lại.
            </span>
          </div>
        ) : null}

        {error !== null ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}

        {readOnly ? null : (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
            <p className="text-xs text-muted-foreground">
              {isDirty
                ? "Bạn có thay đổi chưa lưu."
                : profile === null
                  ? "Tên hiển thị mặc định lấy từ tài khoản của bạn."
                  : "Thông tin đã được đồng bộ."}
            </p>
            <div className="flex items-center gap-2">
              {profile !== null ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={!isDirty || saving}
                  onClick={() => form.reset()}
                >
                  Hoàn tác
                </Button>
              ) : null}
              <Button
                type="submit"
                loading={saving}
                disabled={
                  profile === null ? applicationBlocked : !isDirty
                }
                leftIcon={<Save className="size-4" strokeWidth={1.9} aria-hidden />}
              >
                {profile === null ? "Gửi hồ sơ chủ trọ" : "Lưu thay đổi"}
              </Button>
            </div>
          </div>
        )}

        {!readOnly && profile === null && applicationBlockedHint !== undefined ? (
          <p className="text-xs font-medium text-status-yellow-fg">
            {applicationBlockedHint}
          </p>
        ) : null}

        {!readOnly && !profile ? (
          <p className={cn("text-xs text-muted-foreground")}>
            Hồ sơ cần xác minh danh tính (CCCD) hoàn tất trước khi gửi. Sau khi gửi,
            quản trị viên sẽ xét duyệt trong 1–2 ngày làm việc.
          </p>
        ) : null}
      </form>
    </section>
  );
}
