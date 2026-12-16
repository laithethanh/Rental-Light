import type { BillDetail } from "@repo/types";
import { formatDate, formatMoney } from "@repo/formatters";
import {
  BILL_ITEM_TYPE_LABEL,
  BILL_TYPE_LABEL,
  billRemaining,
} from "../../lib/billing";
import { absoluteMoney } from "../../lib/money";

export interface PrintBillLayoutProps {
  detail: BillDetail;
}

export function PrintBillLayout({ detail }: PrintBillLayoutProps) {
  const { bill, details, usage, paymentInstruction } = detail;
  const remaining = billRemaining(bill.totalAmount, bill.paidAmount);

  return (
    <div className="print-area hidden bg-white text-black print:block">
      <div className="mx-auto max-w-[190mm] text-[13px] leading-relaxed">
        <header className="flex items-start justify-between gap-6 border-b border-black/20 pb-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              HÓA ĐƠN THANH TOÁN
            </h1>
            <p className="mt-1 text-sm">
              {BILL_TYPE_LABEL[
                bill.billType as keyof typeof BILL_TYPE_LABEL
              ] ?? "Hóa đơn"}{" "}
              · Tháng {bill.month}/{bill.year}
            </p>
            <p className="mt-0.5 text-xs text-black/60">{bill.billCode}</p>
          </div>
          <div className="text-right text-xs">
            <p className="text-base font-semibold">{bill.houseName}</p>
            <p className="mt-1 max-w-[70mm]">{bill.houseAddress}</p>
          </div>
        </header>

        <section className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1 text-xs">
          <p>
            <span className="text-black/60">Phòng: </span>
            <span className="font-semibold">{bill.roomNumber}</span>
          </p>
          <p>
            <span className="text-black/60">Khách thuê: </span>
            <span className="font-semibold">{bill.tenantFullName}</span>
          </p>
          <p>
            <span className="text-black/60">Hợp đồng: </span>
            {bill.contractCode}
          </p>
          <p>
            <span className="text-black/60">Kỳ: </span>
            {formatDate(bill.periodStart)} - {formatDate(bill.periodEnd)}
          </p>
          <p>
            <span className="text-black/60">Ngày phát hành: </span>
            {bill.issuedAt === null ? "—" : formatDate(bill.issuedAt)}
          </p>
          <p>
            <span className="text-black/60">Hạn thanh toán: </span>
            <span className="font-semibold">{formatDate(bill.dueDate)}</span>
          </p>
        </section>

        <table className="mt-4 w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-black/30 text-left">
              <th className="py-1.5 pr-2 font-semibold">Khoản mục</th>
              <th className="py-1.5 pr-2 text-center font-semibold">SL</th>
              <th className="py-1.5 pr-2 text-right font-semibold">Đơn giá</th>
              <th className="py-1.5 text-right font-semibold">Thành tiền</th>
            </tr>
          </thead>
          <tbody>
            {details.map((item) => {
              const row =
                item.serviceId === null
                  ? null
                  : (usage.find(
                      (entry) => entry.serviceId === item.serviceId,
                    ) ?? null);

              return (
                <tr key={item.id} className="border-b border-black/10 align-top">
                  <td className="py-1.5 pr-2">
                    <p className="font-medium">{item.description}</p>
                    <p className="text-[11px] text-black/50">
                      {BILL_ITEM_TYPE_LABEL[
                        item.itemType as keyof typeof BILL_ITEM_TYPE_LABEL
                      ] ?? item.itemType}
                      {row !== null
                        ? ` · ${row.oldValue} → ${row.newValue} ${row.unit}`
                        : ""}
                    </p>
                  </td>
                  <td className="py-1.5 pr-2 text-center">
                    {row !== null ? row.usageValue : item.quantity}
                  </td>
                  <td className="py-1.5 pr-2 text-right">
                    {formatMoney(item.unitPrice)}
                  </td>
                  <td className="py-1.5 text-right font-medium">
                    {item.itemType === "discount" ? "−" : ""}
                    {formatMoney(absoluteMoney(item.subTotal))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <section className="mt-3 ml-auto w-full max-w-[80mm] space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-black/60">Tiền phòng</span>
            <span>{formatMoney(bill.roomAmount)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-black/60">Dịch vụ</span>
            <span>{formatMoney(bill.serviceAmount)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-black/60">Khác</span>
            <span>{formatMoney(bill.otherAmount)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-black/60">Giảm trừ</span>
            <span>−{formatMoney(bill.discountAmount)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-black/60">Phạt chậm</span>
            <span>{formatMoney(bill.lateFee)}</span>
          </div>
          <div className="flex justify-between border-t border-black/30 pt-1.5 text-sm font-bold">
            <span>Tổng cộng</span>
            <span>{formatMoney(bill.totalAmount)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-black/60">Đã thanh toán</span>
            <span>{formatMoney(bill.paidAmount)}</span>
          </div>
          <div className="flex justify-between font-semibold">
            <span>Còn lại</span>
            <span>{formatMoney(remaining)}</span>
          </div>
        </section>

        {paymentInstruction !== null ? (
          <section className="mt-4 flex items-start gap-4 rounded border border-black/15 p-3 text-xs">
            {paymentInstruction.qrImageUrl.trim() !== "" ? (
              <img
                src={paymentInstruction.qrImageUrl}
                alt="Mã QR thanh toán"
                className="size-24 shrink-0 object-contain"
              />
            ) : null}
            <div className="space-y-0.5">
              <p className="font-semibold">Thông tin chuyển khoản</p>
              <p>
                Ngân hàng: {paymentInstruction.bankName} (
                {paymentInstruction.bankBin})
              </p>
              <p>Số tài khoản: {paymentInstruction.accountNumber}</p>
              <p>Chủ tài khoản: {paymentInstruction.accountHolder}</p>
              <p>Số tiền: {formatMoney(paymentInstruction.amount)}</p>
              <p>Nội dung: {paymentInstruction.transferContent}</p>
            </div>
          </section>
        ) : null}

        {bill.note !== null && bill.note.trim() !== "" ? (
          <section className="mt-3 text-xs">
            <p className="font-semibold">Ghi chú</p>
            <p className="mt-0.5 whitespace-pre-line">{bill.note}</p>
          </section>
        ) : null}

        <footer className="mt-8 flex justify-between gap-8 text-xs">
          <div className="text-center">
            <p className="font-semibold">Người thuê</p>
            <p className="mt-0.5 text-black/50">(Ký, ghi rõ họ tên)</p>
            <p className="mt-14">{bill.tenantFullName}</p>
          </div>
          <div className="text-center">
            <p className="font-semibold">Chủ trọ</p>
            <p className="mt-0.5 text-black/50">(Ký, ghi rõ họ tên)</p>
            <p className="mt-14">{bill.houseName}</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
