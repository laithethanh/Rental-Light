import {
  ApiError,
  extractValidationIssues,
  getApiErrorMessage,
} from "@repo/api-client";
import {
  settingsFormSchema,
  type SettingsFormValues,
} from "@repo/contracts";
import {
  PERMISSION_CODES,
  type AppSettings,
  type UpdateAppSettingsInput,
} from "@repo/types";
import {
  Button,
  ConfirmDialog,
  DateTimeText,
  ErrorState,
  ForbiddenState,
  MoneyInput,
  PageHeader,
  Skeleton,
  TextField,
  formatMoneyInputDisplay,
} from "@repo/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import Decimal from "decimal.js";
import {
  AlertTriangle,
  CheckCircle2,
  Globe2,
  Percent,
  Save,
  Settings2,
  Undo2,
  Wallet,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { adminKeys } from "../lib/query-keys";
import { settingsApi } from "../lib/settings-api";
import { useUpdateSettingsMutation } from "../lib/settings-mutations";

const FIELD_BY_PATH = {
  appName: "appName",
  logoMediaId: "logoMediaId",
  supportPhone: "supportPhone",
  supportEmail: "supportEmail",
  currency: "currency",
  timeZone: "timeZone",
  defaultCommissionPercent: "defaultCommissionPercent",
  depositHoldHours: "depositHoldHours",
  lateFeePercent: "lateFeePercent",
  lateFeeGraceDays: "lateFeeGraceDays",
  vatPercent: "vatPercent",
  subscriptionPricePerRoom: "subscriptionPricePerRoom",
  subscriptionGraceDays: "subscriptionGraceDays",
  subscriptionWarnDaysBefore: "subscriptionWarnDaysBefore",
} as const;

const PLATFORM_FIELDS = new Set([
  "appName",
  "logoMediaId",
  "supportPhone",
  "supportEmail",
  "currency",
  "timeZone",
]);

const OPERATION_FIELDS = new Set([
  "defaultCommissionPercent",
  "depositHoldHours",
  "lateFeePercent",
  "lateFeeGraceDays",
  "paymentProvider",
]);

const toDecimalString = (value: string, fractionDigits: number): string => {
  try {
    return new Decimal(value).toFixed(fractionDigits);
  } catch {
    return fractionDigits === 0 ? "0" : "0.00";
  }
};

const toNumber = (value: string): number => {
  try {
    return new Decimal(value.replace(",", ".")).toNumber();
  } catch {
    return Number.NaN;
  }
};

const toFormValues = (settings: AppSettings): SettingsFormValues => ({
  appName: settings.appName,
  logoMediaId:
    settings.logoMediaId === null ? "" : String(settings.logoMediaId),
  supportPhone: settings.supportPhone ?? "",
  supportEmail: settings.supportEmail ?? "",
  currency: settings.currency,
  timeZone: settings.timeZone,
  defaultCommissionPercent: toDecimalString(
    settings.defaultCommissionPercent,
    2,
  ),
  depositHoldHours: String(settings.depositHoldHours),
  lateFeePercent: toDecimalString(settings.lateFeePercent, 2),
  lateFeeGraceDays: String(settings.lateFeeGraceDays),
  vatPercent: toDecimalString(settings.vatPercent, 2),
  subscriptionPricePerRoom: toDecimalString(
    settings.subscriptionPricePerRoom,
    0,
  ),
  subscriptionGraceDays: String(settings.subscriptionGraceDays),
  subscriptionWarnDaysBefore: String(settings.subscriptionWarnDaysBefore),
});

const buildInput = (
  values: SettingsFormValues,
  settings: AppSettings,
): UpdateAppSettingsInput | null => {
  const input: UpdateAppSettingsInput = {};

  const appName = values.appName.trim();
  const logoMediaRaw = values.logoMediaId.trim();
  const logoMediaId =
    logoMediaRaw === "" ? null : Number(logoMediaRaw);
  const supportPhone = values.supportPhone.trim();
  const supportEmail = values.supportEmail.trim();
  const currency = values.currency.trim().toUpperCase();
  const timeZone = values.timeZone.trim();
  const defaultCommissionPercent = toNumber(values.defaultCommissionPercent);
  const depositHoldHours = toNumber(values.depositHoldHours);
  const lateFeePercent = toNumber(values.lateFeePercent);
  const lateFeeGraceDays = toNumber(values.lateFeeGraceDays);
  const vatPercent = toNumber(values.vatPercent);
  const subscriptionPricePerRoom = toNumber(values.subscriptionPricePerRoom);
  const subscriptionGraceDays = toNumber(values.subscriptionGraceDays);
  const subscriptionWarnDaysBefore = toNumber(
    values.subscriptionWarnDaysBefore,
  );

  if (appName !== settings.appName) {
    input.appName = appName;
  }
  if (logoMediaId !== settings.logoMediaId) {
    input.logoMediaId = logoMediaId;
  }
  if ((supportPhone === "" ? null : supportPhone) !== settings.supportPhone) {
    input.supportPhone = supportPhone === "" ? null : supportPhone;
  }
  if ((supportEmail === "" ? null : supportEmail) !== settings.supportEmail) {
    input.supportEmail = supportEmail === "" ? null : supportEmail;
  }
  if (currency !== settings.currency) {
    input.currency = currency;
  }
  if (timeZone !== settings.timeZone) {
    input.timeZone = timeZone;
  }
  if (
    defaultCommissionPercent !==
    toNumber(settings.defaultCommissionPercent)
  ) {
    input.defaultCommissionPercent = defaultCommissionPercent;
  }
  if (depositHoldHours !== settings.depositHoldHours) {
    input.depositHoldHours = depositHoldHours;
  }
  if (lateFeePercent !== toNumber(settings.lateFeePercent)) {
    input.lateFeePercent = lateFeePercent;
  }
  if (lateFeeGraceDays !== settings.lateFeeGraceDays) {
    input.lateFeeGraceDays = lateFeeGraceDays;
  }
  if (vatPercent !== toNumber(settings.vatPercent)) {
    input.vatPercent = vatPercent;
  }
  if (subscriptionPricePerRoom !== toNumber(settings.subscriptionPricePerRoom)) {
    input.subscriptionPricePerRoom = subscriptionPricePerRoom;
  }
  if (subscriptionGraceDays !== settings.subscriptionGraceDays) {
    input.subscriptionGraceDays = subscriptionGraceDays;
  }
  if (
    subscriptionWarnDaysBefore !== settings.subscriptionWarnDaysBefore
  ) {
    input.subscriptionWarnDaysBefore = subscriptionWarnDaysBefore;
  }

  return Object.keys(input).length === 0 ? null : input;
};

const hasPlatformChanges = (input: UpdateAppSettingsInput): boolean =>
  input.appName !== undefined ||
  input.logoMediaId !== undefined ||
  input.supportPhone !== undefined ||
  input.supportEmail !== undefined ||
  input.currency !== undefined ||
  input.timeZone !== undefined;

const hasOperationChanges = (input: UpdateAppSettingsInput): boolean =>
  input.defaultCommissionPercent !== undefined ||
  input.depositHoldHours !== undefined ||
  input.lateFeePercent !== undefined ||
  input.lateFeeGraceDays !== undefined ||
  input.paymentProvider !== undefined;

const hasSubscriptionChanges = (input: UpdateAppSettingsInput): boolean =>
  input.subscriptionPricePerRoom !== undefined ||
  input.subscriptionGraceDays !== undefined ||
  input.subscriptionWarnDaysBefore !== undefined;

type SettingsSectionKey = "platform" | "operations" | "vat" | "subscription";

type SettingsSectionErrors = Record<SettingsSectionKey, string | null>;

const emptySectionErrors = (): SettingsSectionErrors => ({
  platform: null,
  operations: null,
  vat: null,
  subscription: null,
});

const changedSettingsSections = (
  input: UpdateAppSettingsInput,
): SettingsSectionKey[] => {
  const sections: SettingsSectionKey[] = [];

  if (hasPlatformChanges(input)) sections.push("platform");
  if (hasOperationChanges(input)) sections.push("operations");
  if (input.vatPercent !== undefined) sections.push("vat");
  if (hasSubscriptionChanges(input)) sections.push("subscription");

  return sections;
};

const sectionForIssuePath = (path: string): SettingsSectionKey | undefined => {
  if (path === "vatPercent") return "vat";
  if (path.startsWith("subscription")) return "subscription";
  if (PLATFORM_FIELDS.has(path)) return "platform";
  if (OPERATION_FIELDS.has(path)) return "operations";

  return undefined;
};

const SETTINGS_SAVE_COPY: Record<
  SettingsSectionKey | "all",
  { fallback: string; conflictFallback: string }
> = {
  platform: {
    fallback: "Không thể cập nhật thông tin nền tảng. Vui lòng thử lại.",
    conflictFallback:
      "Không thể cập nhật thông tin nền tảng vì cấu hình vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
  },
  operations: {
    fallback: "Không thể cập nhật cấu hình vận hành. Vui lòng thử lại.",
    conflictFallback:
      "Không thể cập nhật cấu hình vận hành vì cấu hình vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
  },
  vat: {
    fallback: "Không thể cập nhật thuế VAT. Vui lòng thử lại.",
    conflictFallback:
      "Không thể cập nhật thuế VAT vì cấu hình vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
  },
  subscription: {
    fallback: "Không thể cập nhật phí quản lý & chu kỳ. Vui lòng thử lại.",
    conflictFallback:
      "Không thể cập nhật phí quản lý & chu kỳ vì cấu hình vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
  },
  all: {
    fallback: "Không thể cập nhật cấu hình hệ thống. Vui lòng thử lại.",
    conflictFallback:
      "Không thể cập nhật cấu hình hệ thống vì cấu hình vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
  },
};

type NoticeTone = "success" | "warning" | "error";

interface Notice {
  tone: NoticeTone;
  message: string;
}

export function SettingsPage() {
  const query = useQuery({
    queryKey: adminKeys.settings(),
    queryFn: () => settingsApi.get(),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const description = (
    <span>
      Áp dụng cho toàn sàn.
      {query.data !== undefined ? (
        <>
          {" "}
          Cập nhật lần cuối <DateTimeText value={query.data.updatedAt} />.
        </>
      ) : null}
    </span>
  );

  return (
    <div className="mx-auto w-full max-w-3xl">
      <PageHeader title="Cấu hình hệ thống" description={description} />

      {query.isPending ? (
        <SettingsSkeleton />
      ) : query.isError || query.data === undefined ? (
        query.error instanceof ApiError && query.error.status === 403 ? (
          <ForbiddenState permission={PERMISSION_CODES.SYSTEM_SETTINGS} />
        ) : (
          <ErrorState
            title="Không thể tải cấu hình hệ thống"
            error={query.error}
            onRetry={() => void query.refetch()}
          />
        )
      ) : (
        <SettingsForm settings={query.data} />
      )}
    </div>
  );
}

function SettingsForm({ settings }: { settings: AppSettings }) {
  const mutation = useUpdateSettingsMutation();
  const [banner, setBanner] = useState<Notice | null>(null);
  const [sectionErrors, setSectionErrors] =
    useState<SettingsSectionErrors>(emptySectionErrors);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingInput, setPendingInput] =
    useState<UpdateAppSettingsInput | null>(null);

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsFormSchema),
    defaultValues: toFormValues(settings),
    mode: "onChange",
  });

  const { errors } = form.formState;
  const values = useWatch({
    control: form.control,
    compute: (formValues) => formValues,
  });
  const input = buildInput(values, settings);
  const dirty = input !== null;
  const formValid = settingsFormSchema.safeParse(values).success;
  const saving = mutation.isPending;
  const canSave = dirty && formValid && !saving;

  const handleSaveError = (
    error: unknown,
    attemptedInput: UpdateAppSettingsInput,
  ) => {
    const issues = extractValidationIssues(error);
    const changed = changedSettingsSections(attemptedInput);
    const targetSections: readonly SettingsSectionKey[] =
      changed.length > 0
        ? changed
        : ["platform", "operations", "vat", "subscription"];
    const sectionMessages = emptySectionErrors();
    const rootMessages: string[] = [];
    let hasFieldIssue = false;

    const appendMessage = (section: SettingsSectionKey, message: string) => {
      const current = sectionMessages[section];

      if (current === null) {
        sectionMessages[section] = message;
      } else if (!current.includes(message)) {
        sectionMessages[section] = `${current} ${message}`;
      }
    };

    for (const issue of issues) {
      const field = FIELD_BY_PATH[issue.path as keyof typeof FIELD_BY_PATH];

      if (field !== undefined) {
        form.setError(field, { message: issue.message });
        hasFieldIssue = true;
        continue;
      }

      const section = sectionForIssuePath(issue.path);

      if (section !== undefined) {
        appendMessage(section, issue.message);
      } else if (!rootMessages.includes(issue.message)) {
        rootMessages.push(issue.message);
      }
    }

    const singleSection = changed[0];
    const copyKey: SettingsSectionKey | "all" =
      changed.length === 1 && singleSection !== undefined
        ? singleSection
        : "all";
    const copy = SETTINGS_SAVE_COPY[copyKey];
    const message = getApiErrorMessage(error, copy.fallback, {
      conflictFallback: copy.conflictFallback,
    });

    if (rootMessages.length > 0) {
      for (const rootMessage of rootMessages) {
        for (const section of targetSections) {
          appendMessage(section, rootMessage);
        }
      }
    } else if (/ít nhất một trường/i.test(message) || !hasFieldIssue) {
      for (const section of targetSections) {
        appendMessage(section, message);
      }
    }

    if (
      sectionMessages.platform !== null ||
      sectionMessages.operations !== null ||
      sectionMessages.vat !== null ||
      sectionMessages.subscription !== null
    ) {
      setSectionErrors(sectionMessages);
    }
  };

  const performSave = async (
    nextInput: UpdateAppSettingsInput,
  ): Promise<void> => {
    setBanner(null);
    setSectionErrors(emptySectionErrors());
    form.clearErrors();

    try {
      const result = await mutation.mutateAsync(nextInput);

      form.reset(toFormValues(result.settings));

      if (result.synced !== null) {
        setBanner({
          tone: "success",
          message: `Đã lưu và đồng bộ ${result.synced} nhà.`,
        });
      } else if (hasSubscriptionChanges(nextInput)) {
        setBanner({
          tone: "warning",
          message:
            "Đã lưu cấu hình nhưng chưa đồng bộ được kỳ phí. Hệ thống sẽ tự thử lại.",
        });
      } else {
        setBanner({ tone: "success", message: "Đã lưu cấu hình hệ thống." });
      }
    } catch (error) {
      handleSaveError(error, nextInput);
    }
  };

  const onValid = (formValues: SettingsFormValues) => {
    const nextInput = buildInput(formValues, settings);

    if (nextInput === null) return;

    if (hasSubscriptionChanges(nextInput)) {
      setPendingInput(nextInput);
      setConfirmOpen(true);
      return;
    }

    void performSave(nextInput);
  };

  const handleConfirm = async () => {
    if (pendingInput === null) return;

    await performSave(pendingInput);
    setPendingInput(null);
    setConfirmOpen(false);
  };

  const handleConfirmOpenChange = (open: boolean) => {
    setConfirmOpen(open);

    if (!open) {
      setPendingInput(null);
    }
  };

  const reset = () => {
    form.reset(toFormValues(settings));
    setSectionErrors(emptySectionErrors());
    setBanner(null);
  };

  const submit = form.handleSubmit(onValid);

  return (
    <>
      <form
        onSubmit={(event) => void submit(event)}
        className="space-y-5"
        noValidate
      >
        {banner !== null ? (
          <NoticeBanner tone={banner.tone} message={banner.message} />
        ) : null}

        <SettingsSection
          icon={<Globe2 className="size-4" strokeWidth={1.9} aria-hidden />}
          title="Thông tin nền tảng"
          description="Tên hiển thị, logo, kênh hỗ trợ và định dạng khu vực."
          error={sectionErrors.platform}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <TextField
                label="Tên nền tảng"
                required
                type="text"
                autoComplete="off"
                placeholder="Rental Management System"
                disabled={saving}
                hint="Dùng cho tiêu đề, email và nội dung thông báo."
                error={errors.appName?.message}
                {...form.register("appName")}
              />
            </div>

            <TextField
              label="ID file logo"
              optional
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Để trống nếu không dùng logo"
              disabled={saving}
              hint="ID media của logo đã tải lên hệ thống."
              error={errors.logoMediaId?.message}
              {...form.register("logoMediaId")}
            />

            <TextField
              label="Mã tiền tệ"
              required
              type="text"
              autoComplete="off"
              maxLength={3}
              placeholder="VND"
              disabled={saving}
              hint="Mã ISO 4217 gồm 3 chữ cái."
              error={errors.currency?.message}
              {...form.register("currency")}
            />

            <TextField
              label="Số điện thoại hỗ trợ"
              optional
              type="text"
              inputMode="tel"
              autoComplete="off"
              placeholder="1900 1234"
              disabled={saving}
              hint="Hiển thị cho người dùng khi cần liên hệ."
              error={errors.supportPhone?.message}
              {...form.register("supportPhone")}
            />

            <TextField
              label="Email hỗ trợ"
              optional
              type="email"
              autoComplete="off"
              placeholder="support@example.com"
              disabled={saving}
              hint="Hiển thị cho người dùng khi cần liên hệ."
              error={errors.supportEmail?.message}
              {...form.register("supportEmail")}
            />

            <div className="sm:col-span-2">
              <TextField
                label="Múi giờ"
                required
                type="text"
                autoComplete="off"
                placeholder="Asia/Ho_Chi_Minh"
                disabled={saving}
                hint="Dữ liệu vẫn lưu theo UTC; múi giờ dùng cho hiển thị."
                error={errors.timeZone?.message}
                {...form.register("timeZone")}
              />
            </div>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<Settings2 className="size-4" strokeWidth={1.9} aria-hidden />}
          title="Vận hành & tài chính"
          description="Thời gian giữ chỗ, hoa hồng mặc định, phí trễ hạn và cổng thanh toán."
          error={sectionErrors.operations}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Hoa hồng mặc định"
              required
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              rightSlot={
                <span className="pr-2 text-xs text-muted-foreground">%</span>
              }
              disabled={saving}
              hint="Áp dụng khi chủ trọ chưa có hoa hồng riêng."
              error={errors.defaultCommissionPercent?.message}
              {...form.register("defaultCommissionPercent")}
            />

            <TextField
              label="Thời gian giữ chỗ"
              required
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="24"
              rightSlot={
                <span className="pr-2 text-xs text-muted-foreground">giờ</span>
              }
              disabled={saving}
              hint="Thời hạn thanh toán cọc trước khi hết hạn giữ phòng."
              error={errors.depositHoldHours?.message}
              {...form.register("depositHoldHours")}
            />

            <TextField
              label="Phí trễ hạn"
              required
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              rightSlot={
                <span className="pr-2 text-xs text-muted-foreground">%</span>
              }
              disabled={saving}
              hint="Tính trên tổng hóa đơn khi quá hạn thanh toán."
              error={errors.lateFeePercent?.message}
              {...form.register("lateFeePercent")}
            />

            <TextField
              label="Số ngày miễn phí trễ hạn"
              required
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              rightSlot={
                <span className="pr-2 text-xs text-muted-foreground">ngày</span>
              }
              disabled={saving}
              hint="Số ngày sau hạn thanh toán trước khi tính phí trễ."
              error={errors.lateFeeGraceDays?.message}
              {...form.register("lateFeeGraceDays")}
            />

            <div className="sm:col-span-2">
              <TextField
                label="Cổng thanh toán nền tảng"
                type="text"
                value="VNPay (vnpay)"
                readOnly
                disabled
                hint="Hiện hệ thống chỉ hỗ trợ VNPay và cấu hình đang dùng giá trị vnpay."
              />
            </div>
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<Percent className="size-4" strokeWidth={1.9} aria-hidden />}
          title="Thuế giá trị gia tăng"
          description="VAT trên đơn đăng tin và hóa đơn phí quản lý."
          error={sectionErrors.vat}
        >
          <div className="max-w-sm">
            <TextField
              label="Thuế suất VAT"
              required
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="10.00"
              rightSlot={
                <span className="pr-2 text-xs text-muted-foreground">%</span>
              }
              disabled={saving}
              hint="Áp dụng cho đơn mới; đơn đã chốt giữ VAT cũ."
              error={errors.vatPercent?.message}
              {...form.register("vatPercent")}
            />
          </div>
        </SettingsSection>

        <SettingsSection
          icon={<Wallet className="size-4" strokeWidth={1.9} aria-hidden />}
          title="Phí quản lý & chu kỳ"
          description="Phí mỗi phòng mỗi tháng, cảnh báo trước hạn và ân hạn sau hạn."
          error={sectionErrors.subscription}
          footer={
            <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 rounded-b-xl border-t border-border bg-card/95 px-4 py-3 backdrop-blur sm:px-5">
              <p
                className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex"
                aria-live="polite"
              >
                {dirty ? (
                  <>
                    <span
                      className="size-1.5 rounded-full bg-status-yellow-fg"
                      aria-hidden
                    />
                    Có thay đổi chưa lưu.
                  </>
                ) : (
                  "Không có thay đổi."
                )}
              </p>
              <div className="flex flex-1 items-center justify-end gap-2 sm:flex-none">
                <Button
                  type="button"
                  variant="outline"
                  size="md"
                  disabled={!dirty || saving}
                  onClick={reset}
                  leftIcon={<Undo2 aria-hidden />}
                >
                  Hoàn tác
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={saving}
                  disabled={!canSave}
                  leftIcon={saving ? undefined : <Save aria-hidden />}
                >
                  Lưu cấu hình
                </Button>
              </div>
            </div>
          }
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Controller
                control={form.control}
                name="subscriptionPricePerRoom"
                render={({ field }) => (
                  <MoneyInput
                    label="Phí quản lý mỗi phòng"
                    required
                    currencySymbol="đ"
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    name={field.name}
                    disabled={saving}
                    placeholder="100.000"
                    hint="Tính theo tháng cho mỗi phòng đang thuộc nhà."
                    error={errors.subscriptionPricePerRoom?.message}
                  />
                )}
              />
            </div>

            <TextField
              label="Cảnh báo trước"
              required
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              rightSlot={
                <span className="pr-2 text-xs text-muted-foreground">ngày</span>
              }
              disabled={saving}
              hint="Số ngày cảnh báo trước ngày đến hạn."
              error={errors.subscriptionWarnDaysBefore?.message}
              {...form.register("subscriptionWarnDaysBefore")}
            />

            <TextField
              label="Ân hạn sau hạn"
              required
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="0"
              rightSlot={
                <span className="pr-2 text-xs text-muted-foreground">ngày</span>
              }
              disabled={saving}
              hint="Số ngày chờ trước khi chuyển quá hạn."
              error={errors.subscriptionGraceDays?.message}
              {...form.register("subscriptionGraceDays")}
            />
          </div>

          <div className="mt-5 flex items-start gap-2 rounded-lg border border-status-yellow-fg/25 bg-status-yellow-bg/60 px-3 py-2.5 text-xs leading-relaxed text-status-yellow-fg">
            <AlertTriangle
              className="mt-0.5 size-3.5 shrink-0"
              strokeWidth={1.9}
              aria-hidden
            />
            <span>
              Thay đổi nhóm phí quản lý sẽ đồng bộ lại kỳ phí cho tất cả nhà khi
              lưu.
            </span>
          </div>
        </SettingsSection>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={handleConfirmOpenChange}
        title="Đồng bộ lại kỳ phí?"
        description="Hệ thống sẽ đồng bộ lại kỳ phí cho tất cả nhà theo cấu hình mới."
        confirmLabel="Lưu và đồng bộ"
        cancelLabel="Hủy"
        loading={saving}
        onConfirm={handleConfirm}
      >
        <div className="space-y-3">
          {pendingInput !== null && hasSubscriptionChanges(pendingInput) ? (
            <dl className="space-y-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2.5 text-sm">
              {pendingInput.subscriptionPricePerRoom !== undefined ? (
                <ConfirmSummaryRow
                  label="Phí quản lý mỗi phòng"
                  value={`${formatMoneyInputDisplay(
                    String(pendingInput.subscriptionPricePerRoom),
                  )} đ/tháng`}
                />
              ) : null}
              {pendingInput.subscriptionWarnDaysBefore !== undefined ? (
                <ConfirmSummaryRow
                  label="Cảnh báo trước"
                  value={`${pendingInput.subscriptionWarnDaysBefore} ngày`}
                />
              ) : null}
              {pendingInput.subscriptionGraceDays !== undefined ? (
                <ConfirmSummaryRow
                  label="Ân hạn sau hạn"
                  value={`${pendingInput.subscriptionGraceDays} ngày`}
                />
              ) : null}
            </dl>
          ) : null}
          <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <AlertTriangle
              className="mt-0.5 size-3.5 shrink-0 text-status-yellow-fg"
              strokeWidth={1.9}
              aria-hidden
            />
            Thao tác này áp dụng cho tất cả nhà đang hoạt động.
          </p>
        </div>
      </ConfirmDialog>
    </>
  );
}

function SettingsSection({
  icon,
  title,
  description,
  error,
  children,
  footer,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  error?: string | null;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-border bg-card shadow-card">
      <header className="flex items-start gap-3 border-b border-border px-4 py-3.5 sm:px-5">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
          {icon}
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            {title}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
      </header>
      <div className="p-4 sm:p-5">
        {error !== undefined && error !== null && error !== "" ? (
          <div className="mb-4">
            <NoticeBanner tone="error" message={error} />
          </div>
        ) : null}
        {children}
      </div>
      {footer}
    </section>
  );
}

function NoticeBanner({
  tone,
  message,
}: {
  tone: NoticeTone;
  message: string;
}) {
  const isError = tone === "error";
  const isWarning = tone === "warning";

  return (
    <div
      role={isError ? "alert" : "status"}
      className={
        isError
          ? "flex items-start gap-2 rounded-xl border border-status-red-fg/20 bg-status-red-bg px-3.5 py-3 text-sm text-status-red-fg"
          : isWarning
            ? "flex items-start gap-2 rounded-xl border border-status-yellow-fg/25 bg-status-yellow-bg/60 px-3.5 py-3 text-sm text-status-yellow-fg"
            : "flex items-start gap-2 rounded-xl border border-status-green-fg/20 bg-status-green-bg px-3.5 py-3 text-sm text-status-green-fg"
      }
    >
      {tone === "success" ? (
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
      ) : (
        <AlertTriangle className="mt-0.5 size-4 shrink-0" strokeWidth={1.9} aria-hidden />
      )}
      <span>{message}</span>
    </div>
  );
}

function ConfirmSummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums text-foreground">
        {value}
      </dd>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div
      className="space-y-5"
      role="status"
      aria-label="Đang tải cấu hình hệ thống"
    >
      <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="mt-2 h-3 w-64 max-w-full" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-10 w-full sm:col-span-2" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
      <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="mt-2 h-3 w-72 max-w-full" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
      <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-2 h-3 w-56 max-w-full" />
        <Skeleton className="mt-5 h-10 w-full max-w-sm" />
      </div>
      <div className="rounded-xl border border-border bg-card p-4 shadow-card sm:p-5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="mt-2 h-3 w-56 max-w-full" />
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-10 w-full sm:col-span-2" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}
