import { zodResolver } from "@hookform/resolvers/zod";
import type { UploadResult } from "@repo/api-client";
import {
  bankAccountHolderSchema,
  bankAccountNumberSchema,
  bankNameSchema,
  normalizeAccountHolder,
  normalizeBankAccountNumber,
} from "@repo/contracts";
import type { BankAccount } from "@repo/types";
import { Button, Modal, TextField } from "@repo/ui";
import { Select, type SelectChangeEvent } from "../ui/select";
import { ArrowRight, Info, Landmark } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { findBankByBin, VN_BANKS } from "../../lib/vn-banks";
import { FileUploadField } from "../ui/file-upload-field";

const CUSTOM_BIN = "custom";

const formSchema = z.object({
  bankBin: z.string(),
  bankName: bankNameSchema,
  customBin: z
    .string()
    .trim()
    .regex(/^\d{3,10}$/, "Mã BIN gồm 3–10 chữ số.")
    .or(z.literal("")),
  accountNumber: bankAccountNumberSchema,
  accountHolder: bankAccountHolderSchema,
  isDefault: z.boolean(),
});

type FormValues = z.infer<typeof formSchema>;

export interface BankAccountDraft {
  bankName: string;
  bankBin: string | null;
  accountNumber: string;
  accountHolder: string;
  qrCodeMediaId: number | null;
  isDefault: boolean;
}

export interface BankAccountFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: BankAccount | null;
  pending?: boolean;
  onContinue: (draft: BankAccountDraft) => void;
}

export function BankAccountFormDialog({
  open,
  onOpenChange,
  account,
  pending = false,
  onContinue,
}: BankAccountFormDialogProps) {
  const [qrFiles, setQrFiles] = useState<UploadResult[]>([]);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      bankBin: "",
      bankName: "",
      customBin: "",
      accountNumber: "",
      accountHolder: "",
      isDefault: false,
    },
    mode: "onTouched",
  });

  const { errors } = form.formState;
  const selectedBin = form.watch("bankBin");
  const isCustom = selectedBin === CUSTOM_BIN;

  useEffect(() => {
    if (!open) return;

    setQrFiles([]);

    const matched =
      account === null
        ? undefined
        : (VN_BANKS.find(
            (bank) =>
              bank.name === account.bankName || bank.shortName === account.bankName,
          ) ??
          (account.bankBin !== null
            ? findBankByBin(account.bankBin)
            : undefined));

    form.reset({
      bankBin: matched?.bin ?? (account !== null ? CUSTOM_BIN : ""),
      bankName: matched?.name ?? account?.bankName ?? "",
      customBin: account?.bankBin ?? "",
      accountNumber: "",
      accountHolder: account?.accountHolder ?? "",
      isDefault: account?.isDefault ?? false,
    });
  }, [open, account, form]);

  const handleBankChange = (event: SelectChangeEvent) => {
    const value = event.target.value;
    const bank = VN_BANKS.find((item) => item.bin === value);

    form.setValue("bankBin", value, { shouldDirty: true });

    if (bank !== undefined) {
      form.setValue("bankName", bank.name, { shouldDirty: true });
      form.clearErrors("bankName");
      form.clearErrors("customBin");
      return;
    }

    if (value === CUSTOM_BIN) {
      form.setValue("bankName", "", { shouldDirty: true });
      form.setValue("customBin", "", { shouldDirty: true });
      return;
    }

    form.setValue("bankName", "", { shouldDirty: true });
  };

  const submit = form.handleSubmit((values) => {
    const bankBin =
      values.bankBin === CUSTOM_BIN
        ? values.customBin.trim() === ""
          ? null
          : values.customBin.trim()
        : values.bankBin === ""
          ? null
          : values.bankBin;

    const uploadedQr = qrFiles[qrFiles.length - 1];

    onContinue({
      bankName: values.bankName.trim(),
      bankBin,
      accountNumber: normalizeBankAccountNumber(values.accountNumber),
      accountHolder: normalizeAccountHolder(values.accountHolder),
      qrCodeMediaId:
        uploadedQr !== undefined
          ? uploadedQr.mediaId
          : (account?.qrCodeMediaId ?? null),
      isDefault: values.isDefault,
    });
  });

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={account === null ? "Thêm tài khoản ngân hàng" : "Cập nhật tài khoản ngân hàng"}
      description="Thông tin này dùng để tạo QR nhận tiền và chuyển khoản cho người thuê."
      footer={
        <div className="flex w-full items-center justify-end gap-2">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => onOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            form="bank-account-form"
            loading={pending}
            rightIcon={pending ? undefined : <ArrowRight className="size-4" strokeWidth={1.9} aria-hidden />}
          >
            Tiếp tục
          </Button>
        </div>
      }
    >
      <form id="bank-account-form" className="space-y-4" onSubmit={submit} noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Ngân hàng"
            required
            value={selectedBin}
            onChange={handleBankChange}
            error={errors.bankName?.message}
          >
            <option value="">Chọn ngân hàng</option>
            {VN_BANKS.map((bank) => (
              <option key={bank.bin} value={bank.bin}>
                {bank.shortName} — {bank.name}
              </option>
            ))}
            <option value={CUSTOM_BIN}>Ngân hàng khác…</option>
          </Select>

          <TextField
            label="Số tài khoản"
            required
            inputMode="numeric"
            autoComplete="off"
            placeholder={
              account?.accountNumberMasked !== undefined
                ? `Số hiện tại: ${account.accountNumberMasked}`
                : "6–19 chữ số"
            }
            error={errors.accountNumber?.message}
            {...form.register("accountNumber")}
          />

          <TextField
            label="Tên ngân hàng"
            required
            disabled={!isCustom}
            placeholder="VD: Ngân hàng TMCP ABC"
            error={errors.bankName?.message}
            hint={
              isCustom
                ? undefined
                : "Tên ngân hàng được điền tự động theo lựa chọn."
            }
            {...form.register("bankName")}
          />

          {isCustom ? (
            <TextField
              label="Mã BIN"
              optional
              inputMode="numeric"
              placeholder="3–10 chữ số"
              error={errors.customBin?.message}
              hint="Dùng để tạo mã QR chuyển khoản nhanh."
              {...form.register("customBin")}
            />
          ) : null}

          <TextField
            label="Tên chủ tài khoản"
            required
            autoComplete="off"
            placeholder="VD: NGUYEN VAN A"
            error={errors.accountHolder?.message}
            hint="Viết không dấu, đúng như trên thẻ ngân hàng."
            className="sm:col-span-2"
            {...form.register("accountHolder")}
          />
        </div>

        <div className="space-y-2">
          <FileUploadField
            label="Ảnh QR nhận tiền"
            purpose="bank_qr"
            accept="image/*"
            value={qrFiles}
            onChange={setQrFiles}
            optional
            hint="Tải ảnh QR của tài khoản để người thuê quét nhanh khi thanh toán."
          />
          {account?.qrCodeUrl !== null &&
          account?.qrCodeUrl !== undefined &&
          qrFiles.length === 0 ? (
            <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-2">
              <img
                src={account.qrCodeUrl}
                alt="QR hiện tại"
                className="size-14 rounded-md border border-border object-contain"
              />
              <p className="text-xs text-muted-foreground">
                Đang dùng ảnh QR hiện tại. Tải ảnh mới để thay thế.
              </p>
            </div>
          ) : null}
        </div>

        {account === null ? (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-muted/30 px-3 py-2.5">
            <input
              type="checkbox"
              className="mt-0.5 size-4 rounded border-input accent-primary"
              {...form.register("isDefault")}
            />
            <span className="text-sm text-foreground">
              Đặt làm tài khoản mặc định
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Tài khoản mặc định được dùng cho QR nhận tiền của nhà và các khoản thu mới.
              </span>
            </span>
          </label>
        ) : (
          <p className="rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            Dùng thao tác “Đặt mặc định” trên thẻ tài khoản để đổi tài khoản nhận tiền
            chính.
          </p>
        )}

        {account !== null ? (
          <p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
            Vì lý do bảo mật, vui lòng nhập lại đầy đủ số tài khoản khi cập nhật.
          </p>
        ) : null}

        <p className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/[0.04] px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          <Landmark className="mt-0.5 size-3.5 shrink-0 text-primary" strokeWidth={2} aria-hidden />
          Sau bước này, hệ thống sẽ gửi mã OTP tới số điện thoại đã xác minh để xác nhận
          thay đổi.
        </p>
      </form>
    </Modal>
  );
}
