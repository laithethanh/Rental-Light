import type { BillItem, BillUsageRow } from "@repo/types";
import { formatMoney } from "@repo/formatters";
import { cn } from "../../lib/cn";
import { absoluteMoney } from "../../lib/money";
import {
  BILL_ITEM_TYPE_LABEL,
  formatMeterValue,
} from "../../lib/billing";
import { MoneyText } from "../ui/money-text";
import { ReadingImageButton } from "./reading-image-button";

export interface BillItemsTableProps {
  items: readonly BillItem[];
  usage: readonly BillUsageRow[];
}

const usageFor = (
  item: BillItem,
  usage: readonly BillUsageRow[],
): BillUsageRow | null => {
  if (item.serviceId === null) return null;
  return usage.find((row) => row.serviceId === item.serviceId) ?? null;
};

const amountTone = (item: BillItem) =>
  item.itemType === "discount" ? "received" : "default";

const amountPrefix = (item: BillItem) =>
  item.itemType === "discount" ? "−" : "";

export function BillItemsTable({ items, usage }: BillItemsTableProps) {
  return (
    <>
      <div className="surface-panel hidden overflow-x-auto md:block">
        <table className="w-full min-w-[680px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left text-xs font-semibold text-muted-foreground">
              <th className="px-4 py-2.5">Khoản mục</th>
              <th className="px-4 py-2.5">SL / Chỉ số</th>
              <th className="px-4 py-2.5 text-right">Đơn giá</th>
              <th className="px-4 py-2.5 text-right">Thành tiền</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {items.map((item) => {
              const row = usageFor(item, usage);
              const typeLabel = BILL_ITEM_TYPE_LABEL[item.itemType as keyof typeof BILL_ITEM_TYPE_LABEL];

              return (
                <tr key={item.id} className="align-top">
                  <td className="px-4 py-3">
                    <div className="flex items-start gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">
                          {item.description}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {typeLabel ?? item.itemType}
                        </p>
                        {row !== null ? (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {formatMeterValue(row.oldValue)} →{" "}
                            {formatMeterValue(row.newValue)} {row.unit}
                            {row.isMeterReset ? " (reset đồng hồ)" : ""}
                          </p>
                        ) : null}
                      </div>
                      {row !== null && row.imageProofMediaId !== null ? (
                        <ReadingImageButton
                          mediaId={row.imageProofMediaId}
                          disabled
                          onChange={() => undefined}
                        />
                      ) : null}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground tabular-nums">
                    {row !== null ? (
                      <span className="font-medium text-foreground">
                        {formatMeterValue(row.usageValue)} {row.unit}
                      </span>
                    ) : (
                      <>
                        {item.quantity}
                        {item.unit !== null ? ` ${item.unit}` : ""}
                      </>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right text-muted-foreground tabular-nums">
                    {formatMoney(item.unitPrice)}
                  </td>
                  <td
                    className={cn(
                      "px-4 py-3 text-right font-semibold tabular-nums",
                      item.itemType === "discount"
                        ? "text-finance-received"
                        : "text-foreground",
                    )}
                  >
                    {amountPrefix(item)}
                    {formatMoney(absoluteMoney(item.subTotal))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="space-y-2 md:hidden">
        {items.map((item) => {
          const row = usageFor(item, usage);
          const typeLabel = BILL_ITEM_TYPE_LABEL[item.itemType as keyof typeof BILL_ITEM_TYPE_LABEL];

          return (
            <li key={item.id} className="surface-panel p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {item.description}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {typeLabel ?? item.itemType}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-baseline gap-0.5 text-sm font-semibold">
                  {item.itemType === "discount" ? (
                    <span className="text-finance-received">−</span>
                  ) : null}
                  <MoneyText
                    value={absoluteMoney(item.subTotal)}
                    tone={amountTone(item)}
                  />
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {row !== null
                    ? `${formatMeterValue(row.usageValue)} ${row.unit}`
                    : `${item.quantity}${item.unit !== null ? ` ${item.unit}` : ""}`}
                </span>
                <span>{formatMoney(item.unitPrice)}</span>
              </div>
              {row !== null ? (
                <div className="mt-1 text-xs text-muted-foreground">
                  Chỉ số: {formatMeterValue(row.oldValue)} →{" "}
                  {formatMeterValue(row.newValue)} {row.unit}
                  {row.isMeterReset ? " (reset)" : ""}
                  {row.imageProofMediaId !== null ? (
                    <span className="ml-2 inline-flex align-middle">
                      <ReadingImageButton
                        mediaId={row.imageProofMediaId}
                        disabled
                        onChange={() => undefined}
                      />
                    </span>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}
