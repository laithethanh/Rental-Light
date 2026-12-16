import type { DepositPaymentInstruction } from "@repo/types";
import { toast } from "@repo/ui";
import { Copy, Landmark, QrCode } from "lucide-react";
import { cn } from "../../lib/cn";
import { formatDateTimeValue } from "../../lib/format";
import { MoneyText } from "../ui/money-text";

export interface PaymentInstructionCardProps {
  instruction: DepositPaymentInstruction;
  className?: string;
}

const safeImageUrl = (value: string): string | null => {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.toString();
  } catch {
    return null;
  }
};

async function copyValue(label: string, value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(`Đã sao chép ${label}.`);
  } catch {
    toast.error("Trình duyệt không cho phép sao chép tự động.");
  }
}

function CopyField({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-2 rounded-lg border border-border bg-card px-2.5 py-2">
      <div className="min-w-0">
        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </p>
        <p
          className={cn(
            "mt-0.5 text-sm font-medium break-words text-foreground",
            mono && "font-mono tracking-tight",
          )}
        >
          {value}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void copyValue(label.toLowerCase(), value)}
        className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={`Sao chép ${label.toLowerCase()}`}
      >
        <Copy className="size-3.5" strokeWidth={1.9} aria-hidden />
      </button>
    </div>
  );
}

export function PaymentInstructionCard({
  instruction,
  className,
}: PaymentInstructionCardProps) {
  const qrUrl = safeImageUrl(instruction.qrImageUrl);

  return (
    <section
      className={cn(
        "overflow-hidden rounded-2xl border border-primary/20 bg-primary/[0.04]",
        className,
      )}
    >
      <div className="flex items-center gap-2 border-b border-primary/15 px-3.5 py-2.5">
        <span className="grid size-7 place-items-center rounded-lg bg-primary/10 text-primary">
          <Landmark className="size-4" strokeWidth={1.9} aria-hidden />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Thông tin chuyển khoản
          </h3>
          <p className="text-[11px] text-muted-foreground">
            Hết hạn lúc {formatDateTimeValue(instruction.expiresAt)}
          </p>
        </div>
        <MoneyText
          value={instruction.amount}
          tone="deposit"
          className="ml-auto text-sm font-semibold"
        />
      </div>

      <div className="grid gap-3 p-3.5 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="grid gap-2 sm:grid-cols-2">
          <CopyField label="Ngân hàng" value={instruction.bankName} />
          <CopyField label="Chủ tài khoản" value={instruction.accountHolder} />
          <CopyField label="Số tài khoản" value={instruction.accountNumber} mono />
          <CopyField label="Nội dung" value={instruction.transferContent} mono />
          <p className="text-xs leading-relaxed text-muted-foreground sm:col-span-2">
            Chuyển đúng số tiền và nội dung để hệ thống đối chiếu tự động. Cọc có thể
            bị hủy nếu quá hạn thanh toán.
          </p>
        </div>

        {qrUrl !== null ? (
          <div className="flex flex-col items-center justify-center gap-1.5">
            <img
              src={qrUrl}
              alt="Mã QR chuyển khoản tiền cọc"
              loading="lazy"
              className="size-36 rounded-xl border border-border bg-white p-1.5 object-contain"
            />
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <QrCode className="size-3.5" strokeWidth={1.9} aria-hidden />
              Quét để chuyển khoản
            </span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
