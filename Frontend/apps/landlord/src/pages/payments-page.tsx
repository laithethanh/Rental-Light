import type {
  Payment,
  PaymentMethod,
  PaymentStatus,
} from "@repo/types";
import { Button, EmptyState, TextField } from "@repo/ui";
import { Select } from "../components/ui/select";
import { ReceiptText, Search, ShieldAlert, Wallet } from "lucide-react";
import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { ConfirmPaymentDialog } from "../components/payments/confirm-payment-dialog";
import { PaymentCard } from "../components/payments/payment-card";
import { PaymentDetailDrawer } from "../components/payments/payment-detail-drawer";
import { RejectPaymentDialog } from "../components/payments/reject-payment-dialog";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, LoadingBlock } from "../components/ui/states";
import { StatusTabs } from "../components/ui/status-tabs";
import { useHousePayments, usePaymentActions } from "../hooks/use-payments";
import { usePermissions } from "@repo/ui/vite";
import { useHouseContext } from "../lib/house-context";
import {
  PAYMENT_METHOD_OPTIONS,
  PAYMENT_STATUS_TABS,
} from "../lib/payments";
import { PERMISSION_CODES } from "@repo/types";

export function PaymentsPage() {
  const params = useParams();
  const { houses, selectedHouseId, selectedHouse } = useHouseContext();
  const permissions = usePermissions();

  const routeHouseId = Number(params.houseId);
  const isHouseScoped = Number.isInteger(routeHouseId) && routeHouseId > 0;
  const houseId = isHouseScoped ? routeHouseId : selectedHouseId;

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.PAYMENT_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Thanh toán"
          breadcrumbs={[{ label: "Nhà trọ", to: "/houses" }, { label: "Thanh toán" }]}
        />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền xem thanh toán."
        />
      </div>
    );
  }

  if (houseId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Thanh toán" />
        <EmptyState
          icon={<Wallet className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Chưa chọn nhà"
          description="Chọn một nhà trọ để xem giao dịch thanh toán."
        />
      </div>
    );
  }

  const houseName =
    selectedHouse !== null && selectedHouse.id === houseId
      ? selectedHouse.name
      : houses.find((house) => house.id === houseId)?.name ?? "Nhà trọ";

  return <PaymentsContent houseId={houseId} houseName={houseName} />;
}

function PaymentsContent({
  houseId,
  houseName,
}: {
  houseId: number;
  houseName: string;
}) {
  const permissions = usePermissions();
  const canConfirm = permissions.has(PERMISSION_CODES.PAYMENT_CONFIRM);
  const actions = usePaymentActions(houseId);

  const [statusTab, setStatusTab] = useState<PaymentStatus | "all">("all");
  const [method, setMethod] = useState<PaymentMethod | "all">("all");
  const [keyword, setKeyword] = useState("");
  const [drawerPaymentId, setDrawerPaymentId] = useState<number | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<Payment | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Payment | null>(null);

  const filters = useMemo(
    () => (statusTab === "all" ? {} : { status: statusTab }),
    [statusTab],
  );

  const query = useHousePayments(houseId, filters);
  const payments = useMemo(
    () => (query.data?.pages ?? []).flatMap((page) => page.items),
    [query.data],
  );

  const visiblePayments = useMemo(() => {
    const needle = keyword.trim().toLowerCase();
    return payments.filter((payment) => {
      if (method !== "all" && payment.method !== method) return false;
      if (needle === "") return true;
      return (
        payment.paymentCode.toLowerCase().includes(needle) ||
        payment.payer.fullName.toLowerCase().includes(needle) ||
        (payment.room?.roomNumber.toLowerCase().includes(needle) ?? false)
      );
    });
  }, [keyword, method, payments]);

  return (
    <div className="space-y-4">
      <PageHeader
        breadcrumbs={[
          { label: "Nhà trọ", to: "/houses" },
          { label: houseName, to: `/houses/${houseId}?tab=overview` },
          { label: "Thanh toán" },
        ]}
        title="Thanh toán"
        description={`Lịch sử giao dịch thanh toán của ${houseName}. Xác nhận tiền chuyển khoản và ghi nhận thu tiền mặt.`}
      />

      <div className="flex flex-col gap-3">
        <StatusTabs
          tabs={PAYMENT_STATUS_TABS}
          value={statusTab}
          onValueChange={(value) => setStatusTab(value as PaymentStatus | "all")}
        />

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <TextField
            aria-label="Tìm giao dịch"
            placeholder="Tìm mã giao dịch, người trả, phòng..."
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            leftIcon={<Search />}
            className="h-9 sm:max-w-xs"
          />
          <Select
            aria-label="Lọc theo phương thức"
            value={method}
            onChange={(event) =>
              setMethod(event.target.value as PaymentMethod | "all")
            }
            className="h-9 sm:max-w-[13rem]"
          >
            {PAYMENT_METHOD_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <span className="text-xs text-muted-foreground sm:ml-auto">
            {visiblePayments.length} giao dịch
          </span>
        </div>
      </div>

      {query.isError ? (
        <ErrorBlock
          error={query.error}
          title="Không tải được danh sách giao dịch thanh toán"
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : query.isLoading ? (
        <LoadingBlock variant="list" rows={5} />
      ) : visiblePayments.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Chưa có giao dịch"
          description={
            keyword.trim() !== "" || method !== "all" || statusTab !== "all"
              ? "Không có giao dịch nào khớp bộ lọc hiện tại."
              : "Các giao dịch thanh toán của nhà này sẽ xuất hiện tại đây."
          }
        />
      ) : (
        <div className="grid gap-2.5 xl:grid-cols-2">
          {visiblePayments.map((payment) => (
            <PaymentCard
              key={payment.id}
              payment={payment}
              onOpen={(item) => setDrawerPaymentId(item.id)}
              onConfirm={canConfirm ? setConfirmTarget : undefined}
              onReject={canConfirm ? setRejectTarget : undefined}
              confirmLoading={
                actions.confirm.isPending &&
                confirmTarget?.id === payment.id
              }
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

      <PaymentDetailDrawer
        open={drawerPaymentId !== null}
        onOpenChange={(next) => {
          if (!next) setDrawerPaymentId(null);
        }}
        paymentId={drawerPaymentId}
        houseId={houseId}
      />

      <ConfirmPaymentDialog
        open={confirmTarget !== null}
        onOpenChange={(next) => {
          if (!next) setConfirmTarget(null);
        }}
        payment={confirmTarget}
        loading={actions.confirm.isPending}
        onConfirm={async () => {
          if (confirmTarget === null) return;
          await actions.confirm.mutateAsync(confirmTarget.id);
          setConfirmTarget(null);
        }}
      />

      <RejectPaymentDialog
        open={rejectTarget !== null}
        onOpenChange={(next) => {
          if (!next) setRejectTarget(null);
        }}
        payment={rejectTarget}
        loading={actions.reject.isPending}
        onReject={async (rejectReason) => {
          if (rejectTarget === null) return;
          await actions.reject.mutateAsync({
            paymentId: rejectTarget.id,
            input: { rejectReason },
          });
          setRejectTarget(null);
        }}
      />
    </div>
  );
}
