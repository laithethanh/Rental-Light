import type { HouseReceivableItem } from "@repo/types";
import { formatDate } from "@repo/formatters";
import { Button, EmptyState } from "@repo/ui";
import {
  CalendarClock,
  CircleCheck,
  HandCoins,
  ReceiptText,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
  Users,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { CashPaymentDialog } from "../components/payments/cash-payment-dialog";
import { PaymentDetailDrawer } from "../components/payments/payment-detail-drawer";
import { ReceivableCard } from "../components/payments/receivable-card";
import { MetricCard } from "../components/ui/metric-card";
import { MoneyText } from "../components/ui/money-text";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, LoadingBlock } from "../components/ui/states";
import { useHouseReceivables } from "../hooks/use-payments";
import { usePermissions } from "@repo/ui/vite";
import { useHouseContext } from "../lib/house-context";
import { compareMoney } from "../lib/money";
import { PERMISSION_CODES } from "@repo/types";

export function ReceivablesPage() {
  const params = useParams();
  const { houses, selectedHouseId, selectedHouse } = useHouseContext();
  const permissions = usePermissions();

  const routeHouseId = Number(params.houseId);
  const isHouseScoped = Number.isInteger(routeHouseId) && routeHouseId > 0;
  const houseId = isHouseScoped ? routeHouseId : selectedHouseId;

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.BILL_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Công nợ"
          breadcrumbs={[{ label: "Nhà trọ", to: "/houses" }, { label: "Công nợ" }]}
        />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền xem công nợ."
        />
      </div>
    );
  }

  if (houseId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Công nợ" />
        <EmptyState
          icon={<HandCoins className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Chưa chọn nhà"
          description="Chọn một nhà trọ để xem công nợ của người thuê."
        />
      </div>
    );
  }

  const houseName =
    selectedHouse !== null && selectedHouse.id === houseId
      ? selectedHouse.name
      : houses.find((house) => house.id === houseId)?.name ?? "Nhà trọ";

  return <ReceivablesContent houseId={houseId} houseName={houseName} />;
}

function ReceivablesContent({
  houseId,
  houseName,
}: {
  houseId: number;
  houseName: string;
}) {
  const permissions = usePermissions();
  const canCollectCash = permissions.has(PERMISSION_CODES.PAYMENT_CONFIRM);

  const query = useHouseReceivables(houseId);
  const [collectTarget, setCollectTarget] =
    useState<HouseReceivableItem | null>(null);
  const [viewPaymentId, setViewPaymentId] = useState<number | null>(null);

  const summary = query.data?.pages[0];
  const items = useMemo(
    () => (query.data?.pages ?? []).flatMap((page) => page.items),
    [query.data],
  );

  const totalDue = summary?.totalDue ?? "0";
  const overdueDue = summary?.overdueDue ?? "0";
  const contractCount = summary?.contractCount ?? 0;
  const hasOverdue = compareMoney(overdueDue, 0) > 0;
  const settled = compareMoney(totalDue, 0) === 0;
  const totalTone = settled
    ? "received"
    : hasOverdue
      ? "overdue"
      : "outstanding";

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: "Nhà trọ", to: "/houses" },
          { label: houseName, to: `/houses/${houseId}?tab=overview` },
          { label: "Công nợ" },
        ]}
        title="Công nợ & phải thu"
        description={`Tổng hợp số tiền người thuê còn nợ tại ${houseName}${
          summary !== undefined ? ` tính đến ${formatDate(summary.asOf)}` : ""
        }.`}
        actions={
          <Button
            variant="outline"
            leftIcon={<RefreshCw />}
            loading={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Làm mới
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Tổng còn phải thu"
          value={<MoneyText value={totalDue} tone={totalTone} />}
          icon={<HandCoins className="size-[18px]" strokeWidth={1.9} aria-hidden />}
          accent={totalTone}
          hint={`${contractCount} hợp đồng đang có công nợ`}
          loading={query.isLoading}
        />
        <MetricCard
          label="Quá hạn"
          value={<MoneyText value={overdueDue} tone={hasOverdue ? "overdue" : "received"} />}
          icon={
            hasOverdue ? (
              <TrendingDown className="size-[18px]" strokeWidth={1.9} aria-hidden />
            ) : (
              <CircleCheck className="size-[18px]" strokeWidth={1.9} aria-hidden />
            )
          }
          accent={hasOverdue ? "overdue" : "received"}
          hint={
            hasOverdue
              ? "Cần ưu tiên nhắc thanh toán"
              : "Không có khoản nào quá hạn"
          }
          loading={query.isLoading}
        />
        <MetricCard
          label="Hợp đồng"
          value={contractCount}
          icon={<Users className="size-[18px]" strokeWidth={1.9} aria-hidden />}
          accent="primary"
          hint={
            summary !== undefined
              ? `Cập nhật ${formatDate(summary.asOf)}`
              : "Đang tải dữ liệu"
          }
          loading={query.isLoading}
        />
      </div>

      {query.isError ? (
        <ErrorBlock
          error={query.error}
          title="Không tải được danh sách công nợ"
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : query.isLoading ? (
        <LoadingBlock variant="list" rows={4} />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không có công nợ"
          description="Tất cả hóa đơn của nhà này đã được thanh toán đầy đủ."
        />
      ) : (
        <div className="grid gap-3 xl:grid-cols-2">
          {items.map((item) => (
            <ReceivableCard
              key={item.contractId}
              item={item}
              houseId={houseId}
              canCollectCash={canCollectCash}
              onCollectCash={setCollectTarget}
            />
          ))}
        </div>
      )}

      {query.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            variant="outline"
            loading={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            Tải thêm
          </Button>
        </div>
      ) : null}

      <CashPaymentDialog
        open={collectTarget !== null}
        onOpenChange={(next) => {
          if (!next) setCollectTarget(null);
        }}
        houseId={houseId}
        contract={
          collectTarget !== null
            ? {
                contractId: collectTarget.contractId,
                tenantName: collectTarget.tenant.fullName,
                roomNumber: collectTarget.roomNumber,
              }
            : null
        }
        onSuccess={(payment) => {
          setCollectTarget(null);
          setViewPaymentId(payment.id);
        }}
      />

      <PaymentDetailDrawer
        open={viewPaymentId !== null}
        onOpenChange={(next) => {
          if (!next) setViewPaymentId(null);
        }}
        paymentId={viewPaymentId}
        houseId={houseId}
      />

      {summary !== undefined ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarClock className="size-3.5" aria-hidden />
          Số liệu tổng hợp lúc {formatDate(summary.asOf)}
        </p>
      ) : null}
    </div>
  );
}
