import type { PaymentReceipt } from "@repo/types";
import { formatDate, formatDateTime, formatMoney } from "@repo/formatters";
import { PAYMENT_METHOD_LABEL } from "../../lib/payments";

export interface ReceiptViewProps {
  receipt: PaymentReceipt;
}

export function ReceiptView({ receipt }: ReceiptViewProps) {
  const house = receipt.room?.house ?? null;
  const roomNumber = receipt.room?.roomNumber ?? null;
  const isDeposit = receipt.billId === null;

  return (
    <article className="print-area mx-auto w-full max-w-2xl rounded-2xl border border-border bg-card px-6 py-8 text-card-foreground shadow-sm print:max-w-none print:rounded-none print:border-0 print:shadow-none">
      <header className="border-b border-dashed border-border pb-4 text-center">
        {house !== null ? (
          <>
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              {house.name}
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {house.address}
            </p>
          </>
        ) : null}
        <p className="mt-4 text-sm font-semibold tracking-[0.18em] text-foreground uppercase">
          Biên nhận thanh toán
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Mã giao dịch: <span className="font-medium">{receipt.paymentCode}</span>
        </p>
      </header>

      <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
        <ReceiptRow label="Người nộp" value={receipt.payer.fullName} />
        {receipt.payer.phone !== null ? (
          <ReceiptRow label="Điện thoại" value={receipt.payer.phone} />
        ) : null}
        <ReceiptRow
          label="Phòng"
          value={roomNumber !== null ? roomNumber : "—"}
        />
        <ReceiptRow
          label="Phương thức"
          value={PAYMENT_METHOD_LABEL[receipt.method]}
        />
        <ReceiptRow
          label="Ngày thanh toán"
          value={
            receipt.paidAt !== null
              ? formatDateTime(receipt.paidAt)
              : formatDateTime(receipt.createdAt)
          }
        />
        {receipt.confirmedAt !== null ? (
          <ReceiptRow
            label="Xác nhận lúc"
            value={formatDateTime(receipt.confirmedAt)}
          />
        ) : null}
        <ReceiptRow
          label="Nội dung"
          value={
            isDeposit
              ? `Thanh toán tiền cọc${receipt.deposit !== null ? ` ${receipt.deposit.depositCode}` : ""}`
              : receipt.transferContent ?? "Thanh toán hóa đơn"
          }
          className="sm:col-span-2"
        />
      </dl>

      {receipt.allocations.length > 0 ? (
        <div className="mt-5 overflow-hidden rounded-lg border border-border">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">Hóa đơn</th>
                <th className="px-3 py-2 font-medium">Kỳ</th>
                <th className="px-3 py-2 text-right font-medium">Số tiền</th>
              </tr>
            </thead>
            <tbody>
              {receipt.allocations.map((allocation, index) => (
                <tr
                  key={`${allocation.billId}-${index}`}
                  className="border-b border-border/60 last:border-0"
                >
                  <td className="px-3 py-2 font-medium text-foreground">
                    {allocation.billCode}
                  </td>
                  <td className="px-3 py-2 text-xs text-muted-foreground">
                    {allocation.periodStart !== undefined &&
                    allocation.periodEnd !== undefined
                      ? `${formatDate(allocation.periodStart)} - ${formatDate(allocation.periodEnd)}`
                      : "—"}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-foreground">
                    {formatMoney(allocation.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="mt-4 flex items-center justify-between rounded-lg bg-muted/50 px-4 py-3 print:bg-transparent print:border print:border-border">
        <span className="text-sm text-muted-foreground">Tổng cộng</span>
        <span className="text-lg font-semibold text-foreground">
          {formatMoney(receipt.amount)}
        </span>
      </div>

      <p className="mt-4 text-center text-xs leading-relaxed text-muted-foreground">
        Biên nhận được tạo tự động từ hệ thống quản lý cho thuê. Vui lòng lưu
        lại để đối chiếu khi cần thiết.
      </p>

      <div className="mt-8 grid grid-cols-2 gap-6 text-center text-sm">
        <div>
          <p className="font-medium text-foreground">Người nộp</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            (Ký, ghi rõ họ tên)
          </p>
          <div className="mt-12 border-t border-border" />
          <p className="mt-1 text-xs text-muted-foreground">
            {receipt.payer.fullName}
          </p>
        </div>
        <div>
          <p className="font-medium text-foreground">Chủ trọ</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            (Ký, ghi rõ họ tên)
          </p>
          <div className="mt-12 border-t border-border" />
          <p className="mt-1 text-xs text-muted-foreground">
            {house?.name ?? "—"}
          </p>
        </div>
      </div>
    </article>
  );
}

function ReceiptRow({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-3">
        <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
        <dd className="text-right font-medium text-foreground">{value}</dd>
      </div>
    </div>
  );
}
