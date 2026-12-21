import dayjs from "dayjs";
import type { BillListItem } from "@repo/types";
import { formatDate, formatMoney } from "@repo/formatters";
import { Button, StatusBadge } from "@repo/ui";
import { Ban, ChevronRight, Pencil, Printer, Send } from "lucide-react";
import { Link } from "react-router-dom";
import { billPeriodLabel, billRemaining, BILL_TONE } from "../../lib/billing";
import { cn } from "../../lib/cn";
import { compareMoney } from "../../lib/money";
import { MoneyText } from "../ui/money-text";

const DUE_SOON_DAYS = 3;

export interface BillCardProps {
  bill: BillListItem;
  detailHref: string;
  showHouse?: boolean;
  highlighted?: boolean;
  selected?: boolean;
  onSelectChange?: (billId: number, selected: boolean) => void;
  onIssue?: (bill: BillListItem) => void;
  onEdit?: (bill: BillListItem) => void;
  onCancel?: (bill: BillListItem) => void;
  onPrint?: (bill: BillListItem) => void;
  actionsDisabled?: boolean;
}

export function BillCard({
  bill,
  detailHref,
  showHouse = false,
  highlighted = false,
  selected = false,
  onSelectChange,
  onIssue,
  onEdit,
  onCancel,
  onPrint,
  actionsDisabled = false,
}: BillCardProps) {
  const remaining = billRemaining(bill.totalAmount, bill.paidAmount);
  const isSettled = bill.status === "paid" || bill.status === "canceled";
  const selectable = bill.status === "draft" && onSelectChange !== undefined;
  const isDraft = bill.status === "draft";
  const canCancel =
    compareMoney(bill.paidAmount, "0") === 0 &&
    (bill.status === "draft" || bill.status === "unpaid");
  const daysUntilDue = dayjs(bill.dueDate)
    .startOf("day")
    .diff(dayjs().startOf("day"), "day");
  const isOverdue =
    bill.status === "overdue" ||
    (!isSettled && !isDraft && daysUntilDue < 0);
  const dueSoon =
    !isSettled &&
    !isDraft &&
    !isOverdue &&
    daysUntilDue >= 0 &&
    daysUntilDue <= DUE_SOON_DAYS;
  const showPrint = onPrint !== undefined && bill.status !== "canceled";
  const hasActions =
    (isDraft && onIssue !== undefined) ||
    (isDraft && onEdit !== undefined) ||
    (canCancel && onCancel !== undefined) ||
    showPrint;

  return (
    <div
      className={cn(
        "surface-panel p-3.5 transition-shadow",
        selected || highlighted ? "ring-2 ring-primary/40" : undefined,
      )}
    >
      <div className="flex items-start gap-3">
        {selectable ? (
          <input
            type="checkbox"
            className="mt-1 size-4 shrink-0 accent-primary"
            checked={selected}
            aria-label={`Chọn hóa đơn ${bill.billCode}`}
            onChange={(event) =>
              onSelectChange?.(bill.id, event.target.checked)
            }
          />
        ) : null}

        <Link
          to={detailHref}
          className="group min-w-0 flex-1 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  Phòng {bill.roomNumber}
                </span>
                <StatusBadge domain="bill" status={bill.status} />
              </div>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {bill.tenantFullName}
                {bill.tenantPhone !== null ? ` · ${bill.tenantPhone}` : ""}
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {showHouse ? `${bill.houseName} · ` : ""}
                {bill.billCode} · {billPeriodLabel(bill.month, bill.year)}
              </p>
            </div>

            <div className="shrink-0 text-right">
              <MoneyText
                value={bill.totalAmount}
                tone={BILL_TONE[bill.status]}
                className="text-base font-semibold"
              />
              {!isSettled && remaining !== "0.00" ? (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Còn {formatMoney(remaining)}
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
            <span
              className={cn(
                "inline-flex items-center gap-1",
                isOverdue
                  ? "font-medium text-finance-overdue"
                  : dueSoon
                    ? "font-medium text-status-yellow-fg"
                    : "text-muted-foreground",
              )}
            >
              {isOverdue && daysUntilDue < 0
                ? `Quá hạn ${Math.abs(daysUntilDue)} ngày`
                : `Hạn ${formatDate(bill.dueDate)}`}
              {dueSoon ? " · sắp đến hạn" : ""}
            </span>
            <span className="inline-flex items-center gap-0.5 font-medium text-primary">
              Chi tiết
              <ChevronRight
                className="size-3.5 transition-transform group-hover:translate-x-0.5"
                strokeWidth={2}
                aria-hidden
              />
            </span>
          </div>
        </Link>
      </div>

      {hasActions ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1 border-t border-border/70 pt-2">
          {isDraft && onIssue !== undefined ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={actionsDisabled}
              leftIcon={<Send className="size-3.5" strokeWidth={2} aria-hidden />}
              onClick={() => onIssue(bill)}
            >
              Phát hành
            </Button>
          ) : null}
          {isDraft && onEdit !== undefined ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={actionsDisabled}
              leftIcon={<Pencil className="size-3.5" strokeWidth={2} aria-hidden />}
              onClick={() => onEdit(bill)}
            >
              Sửa
            </Button>
          ) : null}
          {canCancel && onCancel !== undefined ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={actionsDisabled}
              leftIcon={<Ban className="size-3.5" strokeWidth={2} aria-hidden />}
              onClick={() => onCancel(bill)}
            >
              Hủy
            </Button>
          ) : null}
          {showPrint ? (
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto"
              leftIcon={<Printer className="size-3.5" strokeWidth={2} aria-hidden />}
              onClick={() => onPrint(bill)}
            >
              In
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
