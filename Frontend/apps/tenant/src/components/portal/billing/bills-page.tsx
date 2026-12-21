"use client";

import Decimal from "decimal.js";
import {
  CalendarClock,
  History,
  MapPin,
  ReceiptText,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  BILL_STATUSES,
  type Bill,
  type BillStatus,
  type Payment,
} from "@repo/types";
import { getApiErrorMessage } from "@repo/api-client";
import { EmptyState } from "@/components/data/empty-state";
import { LoadMore } from "@/components/data/load-more";
import { Money } from "@/components/data/money";
import { SkeletonCard } from "@/components/data/skeleton-card";
import { StatusBadge } from "@/components/data/status-badge";
import { Alert } from "@/components/feedback/alert";
import { PageHeader } from "@/components/layout/page-header";
import { useSession } from "@/components/providers/session-provider";
import { useToast } from "@/components/providers/toast-provider";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDate, getStatusMeta } from "@/lib/format";
import { useBills } from "./queries";
import { remainingOf } from "./money";
import { PaymentSheet } from "./payment-sheet";

const STATUS_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  ...BILL_STATUSES.map((status) => ({
    value: status,
    label: getStatusMeta("bill", status).label,
  })),
];

const toStatus = (value: string): BillStatus | undefined =>
  value === ""
    ? undefined
    : (BILL_STATUSES as readonly string[]).includes(value)
      ? (value as BillStatus)
      : undefined;

const isPayable = (bill: Bill, userId: number | undefined): boolean =>
  userId !== undefined &&
  bill.tenantId === userId &&
  remainingOf(bill.totalAmount, bill.paidAmount).greaterThan(0) &&
  bill.status !== "paid" &&
  bill.status !== "canceled" &&
  bill.status !== "draft";

export function BillsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const { user } = useSession();
  const [statusValue, setStatusValue] = useState("");
  const status = toStatus(statusValue);
  const query = useBills(status);
  const [payTarget, setPayTarget] = useState<Bill | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [multiTarget, setMultiTarget] = useState<Bill[] | null>(null);

  const items = useMemo(
    () => query.data?.pages.flatMap((page) => page.data) ?? [],
    [query.data],
  );

  const totalOutstanding = useMemo(
    () =>
      items.reduce(
        (sum, bill) =>
          bill.status === "canceled" || bill.status === "draft"
            ? sum
            : sum.plus(remainingOf(bill.totalAmount, bill.paidAmount)),
        new Decimal(0),
      ),
    [items],
  );

  const selectedBills = useMemo(
    () => items.filter((bill) => selectedIds.includes(bill.id)),
    [items, selectedIds],
  );

  const selectedTotal = useMemo(
    () =>
      selectedBills.reduce(
        (sum, bill) => sum.plus(remainingOf(bill.totalAmount, bill.paidAmount)),
        new Decimal(0),
      ),
    [selectedBills],
  );

  const selectedContractId = selectedBills[0]?.contractId;

  const toggleSelect = (bill: Bill) => {
    if (selectedIds.includes(bill.id)) {
      setSelectedIds((prev) => prev.filter((id) => id !== bill.id));
      return;
    }

    if (
      selectedContractId !== undefined &&
      selectedContractId !== bill.contractId
    ) {
      toast({
        title: "Chỉ gộp được hóa đơn cùng hợp đồng",
        description:
          "Các hóa đơn thanh toán gộp phải thuộc cùng một hợp đồng thuê.",
        variant: "error",
      });
      return;
    }

    setSelectedIds((prev) => [...prev, bill.id]);
  };

  const handleSubmitted = (payment: Payment) => {
    setPayTarget(null);
    setSelectedIds([]);
    void query.refetch();
    toast({
      title: "Đã gửi báo thanh toán",
      description:
        "Chủ trọ sẽ kiểm tra chứng từ và xác nhận giao dịch trong thời gian sớm nhất.",
      variant: "success",
    });
    router.push(`/tai-khoan/thanh-toan/${payment.id}`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Hóa đơn"
        description="Xem chi tiết từng khoản tiền phòng, dịch vụ và theo dõi công nợ của bạn."
        actions={
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/tai-khoan/thanh-toan" />}
          >
            <History className="size-4" aria-hidden />
            Lịch sử thanh toán
          </Button>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
          <span>
            {query.data === undefined
              ? "Đang tải…"
              : `Đã hiển thị ${items.length} hóa đơn${query.hasNextPage ? " · còn nữa, bấm “Tải thêm” bên dưới" : ""}`}
          </span>
          {items.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              Còn nợ
              <Money
                value={totalOutstanding.toFixed(2)}
                className="font-semibold text-status-yellow-fg"
              />
            </span>
          )}
        </div>
        <label htmlFor="bill-status" className="sr-only">
          Lọc hóa đơn theo trạng thái
        </label>
        <Select
          id="bill-status"
          value={statusValue}
          onValueChange={setStatusValue}
          size="sm"
          options={STATUS_OPTIONS}
        />
      </div>

      {selectedBills.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-secondary/60 px-3.5 py-2.5">
          <p className="text-sm text-foreground">
            Đã chọn <span className="font-bold">{selectedBills.length}</span> hóa
            đơn ·{" "}
            <Money
              value={selectedTotal.toFixed(2)}
              className="font-semibold text-status-yellow-fg"
            />
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSelectedIds([])}
            >
              Bỏ chọn
            </Button>
            <Button size="sm" onClick={() => setMultiTarget(selectedBills)}>
              Thanh toán gộp
            </Button>
          </div>
        </div>
      )}

      {query.isPending ? (
        <div className="space-y-3" aria-hidden>
          {Array.from({ length: 3 }).map((_, index) => (
            <SkeletonCard key={index} variant="row" />
          ))}
        </div>
      ) : query.isError ? (
        <Alert variant="destructive" title="Không tải được hóa đơn">
          <p>{getApiErrorMessage(query.error)}</p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => {
              void query.refetch();
            }}
          >
            <RefreshCw className="size-3.5" aria-hidden />
            Thử lại
          </Button>
        </Alert>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="size-6" aria-hidden />}
          title="Chưa có hóa đơn"
          description="Khi chủ trọ phát hành hóa đơn tháng, bạn sẽ thấy chi tiết và trạng thái thanh toán tại đây."
          action={
            <Button nativeButton={false} render={<Link href="/tin-dang" />}>
              Tìm phòng ngay
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          <ul className="space-y-3">
            {items.map((bill) => (
              <BillCard
                key={bill.id}
                bill={bill}
                onPay={() => setPayTarget(bill)}
                selectable={isPayable(bill, user?.id)}
                selected={selectedIds.includes(bill.id)}
                onToggleSelect={() => toggleSelect(bill)}
              />
            ))}
          </ul>

          <LoadMore
            hasMore={query.hasNextPage}
            loading={query.isFetchingNextPage}
            onLoadMore={() => {
              void query.fetchNextPage();
            }}
          />
        </div>
      )}

      {payTarget !== null && (
        <PaymentSheet
          title="Thanh toán hóa đơn"
          description={`Hóa đơn ${payTarget.billCode} · Phòng ${payTarget.roomNumber}`}
          amountDue={remainingOf(
            payTarget.totalAmount,
            payTarget.paidAmount,
          ).toFixed(2)}
          transferContent={`TT ${payTarget.billCode}`}
          allowDirectPayment={payTarget.allowDirectPayment}
          billId={payTarget.id}
          instructionBillId={payTarget.id}
          onClose={() => setPayTarget(null)}
          onSubmitted={handleSubmitted}
        />
      )}

      {multiTarget !== null && multiTarget.length > 0 && (
        <PaymentSheet
          title={`Thanh toán ${multiTarget.length} hóa đơn`}
          description={`Gộp ${multiTarget.length} hóa đơn cùng hợp đồng vào một lần chuyển khoản.`}
          amountDue={multiTarget
            .reduce(
              (sum, bill) =>
                sum.plus(remainingOf(bill.totalAmount, bill.paidAmount)),
              new Decimal(0),
            )
            .toFixed(2)}
          transferContent={`TT ${multiTarget[0].billCode}${
            multiTarget.length > 1 ? ` +${multiTarget.length - 1}` : ""
          }`}
          allowDirectPayment={multiTarget[0].allowDirectPayment}
          allocations={multiTarget.map((bill) => ({
            billId: bill.id,
            amount: remainingOf(bill.totalAmount, bill.paidAmount).toFixed(2),
          }))}
          lockAmount
          instructionBillId={multiTarget[0].id}
          onClose={() => setMultiTarget(null)}
          onSubmitted={handleSubmitted}
        />
      )}
    </div>
  );
}

function BillCard({
  bill,
  onPay,
  selectable,
  selected,
  onToggleSelect,
}: {
  bill: Bill;
  onPay: () => void;
  selectable: boolean;
  selected: boolean;
  onToggleSelect: () => void;
}) {
  const { user } = useSession();
  const isVoid = bill.status === "canceled" || bill.status === "draft";
  const remaining = isVoid
    ? new Decimal(0)
    : remainingOf(bill.totalAmount, bill.paidAmount);
  const payable = isPayable(bill, user?.id);
  const isOverdue = bill.status === "overdue";

  return (
    <li>
      <article
        className={
          isOverdue
            ? "rounded-2xl border border-status-red-fg/30 bg-surface-raised p-4 shadow-card transition-shadow hover:shadow-pop sm:p-5"
            : "rounded-2xl border border-border bg-surface-raised p-4 shadow-card transition-shadow hover:shadow-pop sm:p-5"
        }
      >
        <div className="flex items-start gap-3">
          {selectable && (
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggleSelect}
              aria-label={`Chọn hóa đơn ${bill.billCode} để thanh toán gộp`}
              className="mt-1 size-4 shrink-0 accent-[var(--color-primary)]"
            />
          )}
          <span
            className={
              isOverdue
                ? "inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-status-red-bg text-status-red-fg"
                : "inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground"
            }
          >
            <ReceiptText className="size-5" aria-hidden />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-foreground">
                Tháng {bill.month}/{bill.year} · Phòng {bill.roomNumber}
              </h2>
              <StatusBadge domain="bill" status={bill.status} withDot />
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {bill.houseName} · {bill.houseAddress}
            </p>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarClock className="size-3.5 shrink-0" aria-hidden />
              Hạn đóng {formatDate(bill.dueDate)} · Mã {bill.billCode}
            </p>

            <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-2">
              <div>
                <p className="text-xs text-muted-foreground">Tổng phải trả</p>
                <Money
                  value={bill.totalAmount}
                  className="text-base font-extrabold text-foreground"
                />
              </div>
              {!isVoid && (
                <div>
                  <p className="text-xs text-muted-foreground">Còn nợ</p>
                  <Money
                    value={remaining.toFixed(2)}
                    className={
                      remaining.greaterThan(0)
                        ? "text-base font-bold text-status-yellow-fg"
                        : "text-base font-bold text-status-green-fg"
                    }
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <Button
            variant="outline"
            size="lg"
            className="h-9"
            nativeButton={false}
            render={<Link href={`/tai-khoan/hoa-don/${bill.id}`} />}
          >
            Xem chi tiết
          </Button>
          {payable && (
            <Button size="lg" className="h-9" onClick={onPay}>
              Thanh toán
            </Button>
          )}
        </div>
      </article>
    </li>
  );
}
