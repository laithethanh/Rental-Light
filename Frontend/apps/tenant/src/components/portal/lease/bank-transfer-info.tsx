import Image from "next/image";
import type { BankTransferInstruction } from "@repo/types";
import { formatMoney } from "@/lib/format";
import { CopyValue } from "./copy-value";

function previewQrUrl(
  originalUrl: string,
  amount: string,
  transferContent: string,
): string {
  if (originalUrl === "") {
    return "";
  }

  try {
    const url = new URL(originalUrl);
    url.searchParams.set("amount", amount);
    url.searchParams.set("addInfo", transferContent);
    return url.toString();
  } catch {
    return originalUrl;
  }
}

export function BankTransferInfo({
  instruction,
  amountOverride,
  transferContentOverride,
}: {
  instruction: BankTransferInstruction;
  amountOverride?: string;
  transferContentOverride?: string;
}) {
  const displayAmount = amountOverride ?? instruction.amount;
  const displayContent = transferContentOverride ?? instruction.transferContent;
  const qrImageUrl = previewQrUrl(
    instruction.qrImageUrl,
    displayAmount,
    displayContent,
  );

  return (
    <div className="rounded-xl border border-border bg-surface-sunken p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Thông tin chuyển khoản
      </p>
      <div className="mt-3 flex flex-col gap-4">
        {qrImageUrl !== "" && (
          <div className="mx-auto shrink-0 self-start rounded-lg border border-border bg-white p-1.5">
            <Image
              src={qrImageUrl}
              alt="Mã QR chuyển khoản"
              width={168}
              height={168}
              unoptimized
              className="size-[168px]"
            />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <CopyValue
            label="Số tiền"
            value={formatMoney(displayAmount)}
            copyValue={displayAmount}
          />
          <CopyValue
            label="Nội dung"
            value={displayContent}
            copyValue={displayContent}
          />
          <CopyValue
            label="Số tài khoản"
            value={instruction.accountNumber}
            copyValue={instruction.accountNumber}
          />
          <div className="flex items-start justify-between gap-3 border-b border-border/60 py-2">
            <span className="shrink-0 text-xs text-muted-foreground">Ngân hàng</span>
            <span className="min-w-0 text-right text-sm font-medium text-foreground">
              {instruction.bankName}
            </span>
          </div>
          <div className="flex items-start justify-between gap-3 py-2">
            <span className="shrink-0 text-xs text-muted-foreground">Chủ tài khoản</span>
            <span className="min-w-0 text-right text-sm font-medium text-foreground">
              {instruction.accountHolder}
            </span>
          </div>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Giữ nguyên nội dung chuyển khoản để chủ trọ đối chiếu thanh toán nhanh
        chóng.
      </p>
    </div>
  );
}
