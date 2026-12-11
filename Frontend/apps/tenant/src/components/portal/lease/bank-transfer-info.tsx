import Image from "next/image";
import type { DepositPaymentInstruction } from "@repo/types";
import { formatMoney } from "@/lib/format";
import { CopyValue } from "./copy-value";

export function BankTransferInfo({
  instruction,
}: {
  instruction: DepositPaymentInstruction;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface-sunken p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Thông tin chuyển khoản
      </p>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row">
        {instruction.qrImageUrl !== "" && (
          <div className="mx-auto shrink-0 self-start rounded-lg border border-border bg-white p-1.5 sm:mx-0">
            <Image
              src={instruction.qrImageUrl}
              alt="Mã QR chuyển khoản cọc"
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
            value={formatMoney(instruction.amount)}
            copyValue={instruction.amount}
          />
          <CopyValue
            label="Nội dung"
            value={instruction.transferContent}
            copyValue={instruction.transferContent}
          />
          <CopyValue
            label="Số tài khoản"
            value={instruction.accountNumber}
            copyValue={instruction.accountNumber}
          />
          <div className="flex items-start justify-between gap-3 border-b border-border/60 py-2">
            <span className="text-xs text-muted-foreground">Ngân hàng</span>
            <span className="text-right text-sm font-medium text-foreground">
              {instruction.bankName}
            </span>
          </div>
          <div className="flex items-start justify-between gap-3 py-2">
            <span className="text-xs text-muted-foreground">Chủ tài khoản</span>
            <span className="text-right text-sm font-medium text-foreground">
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
