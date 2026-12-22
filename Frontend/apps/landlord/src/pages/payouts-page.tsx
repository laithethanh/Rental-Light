import {
  PERMISSION_CODES,
  type LandlordPayout,
  type LandlordPayoutStatus,
  type PayoutRecovery,
  type PayoutRecoveryStatus,
} from "@repo/types";
import {
  DataTable,
  DateTimeText,
  EmptyState,
  ErrorState,
  KeyValueList,
  Modal,
  MoneyText,
  Pagination,
  StatusBadge,
  Tabs,
  type DataTableColumn,
  type TabItem,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { Banknote, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "../components/ui/page-header";
import {
  useMyPayout,
  useMyPayouts,
  useMyRecoveries,
} from "../hooks/use-finance";

const PAGE_SIZE = 10;

const PAYOUT_TABS: readonly TabItem[] = [
  { value: "all", label: "Tất cả" },
  { value: "pending", label: "Chờ xử lý" },
  { value: "processing", label: "Đang xử lý" },
  { value: "paid", label: "Đã chi trả" },
  { value: "failed", label: "Thất bại" },
  { value: "canceled", label: "Đã hủy" },
];

const RECOVERY_TABS: readonly TabItem[] = [
  { value: "all", label: "Tất cả" },
  { value: "pending", label: "Chờ thu hồi" },
  { value: "recovered", label: "Đã thu hồi" },
  { value: "failed", label: "Thất bại" },
  { value: "canceled", label: "Đã hủy" },
];

export function PayoutsPage() {
  const permissions = usePermissions();

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.PAYOUT_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Chi trả & thu hồi" />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền xem thông tin chi trả."
        />
      </div>
    );
  }

  return <PayoutsContent />;
}

function PayoutsContent() {
  const [tab, setTab] = useState<"payouts" | "recoveries">("payouts");
  const [payoutPage, setPayoutPage] = useState(1);
  const [payoutStatus, setPayoutStatus] = useState<LandlordPayoutStatus | "all">(
    "all",
  );
  const [recoveryPage, setRecoveryPage] = useState(1);
  const [recoveryStatus, setRecoveryStatus] = useState<
    PayoutRecoveryStatus | "all"
  >("all");
  const [selectedPayoutId, setSelectedPayoutId] = useState<number | null>(null);

  const payoutsQuery = useMyPayouts(payoutPage, payoutStatus);
  const recoveriesQuery = useMyRecoveries(recoveryPage, recoveryStatus);
  const payoutDetail = useMyPayout(selectedPayoutId);

  const payoutRows = payoutsQuery.data?.data ?? [];
  const payoutPagination = payoutsQuery.data?.pagination ?? null;
  const recoveryRows = recoveriesQuery.data?.data ?? [];
  const recoveryPagination = recoveriesQuery.data?.pagination ?? null;
  const selected = payoutDetail.data;

  const payoutColumns: DataTableColumn<LandlordPayout>[] = [
    {
      key: "code",
      header: "Mã kỳ",
      cell: (row) => <span className="font-mono text-xs">{row.payoutCode}</span>,
    },
    {
      key: "period",
      header: "Kỳ chi trả",
      cell: (row) => (
        <span className="text-xs">
          {row.periodStart} → {row.periodEnd}
        </span>
      ),
    },
    {
      key: "gross",
      header: "Tổng thu",
      align: "right",
      cell: (row) => <MoneyText value={row.grossAmount} />,
    },
    {
      key: "commission",
      header: "Hoa hồng",
      align: "right",
      hideBelow: "md",
      cell: (row) => <MoneyText value={row.commissionAmount} />,
    },
    {
      key: "net",
      header: "Thực nhận",
      align: "right",
      cell: (row) => (
        <MoneyText value={row.netAmount} className="font-semibold" />
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => (
        <StatusBadge domain="landlord_payout" status={row.status} />
      ),
    },
    {
      key: "createdAt",
      header: "Tạo lúc",
      hideBelow: "lg",
      cell: (row) => (
        <span className="text-xs text-muted-foreground">
          <DateTimeText value={row.createdAt} mode="absolute" />
        </span>
      ),
    },
  ];

  const recoveryColumns: DataTableColumn<PayoutRecovery>[] = [
    {
      key: "refund",
      header: "Hoàn tiền",
      cell: (row) => (
        <span className="font-mono text-xs">{row.refund.refundCode}</span>
      ),
    },
    {
      key: "payment",
      header: "Giao dịch",
      cell: (row) => (
        <span className="font-mono text-xs">{row.payment.paymentCode}</span>
      ),
    },
    {
      key: "payout",
      header: "Kỳ chi trả",
      hideBelow: "md",
      cell: (row) => (
        <span className="font-mono text-xs">{row.payout.payoutCode}</span>
      ),
    },
    {
      key: "amount",
      header: "Cần thu hồi",
      align: "right",
      cell: (row) => <MoneyText value={row.amount} />,
    },
    {
      key: "recovered",
      header: "Đã thu hồi",
      align: "right",
      cell: (row) => <MoneyText value={row.recoveredAmount} />,
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => (
        <StatusBadge domain="payout_recovery" status={row.status} />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Chi trả & thu hồi"
        description="Theo dõi các kỳ chi trả doanh thu cho bạn và các khoản thu hồi phát sinh khi hoàn tiền."
      />

      <Tabs
        items={[
          { value: "payouts", label: "Kỳ chi trả" },
          { value: "recoveries", label: "Thu hồi" },
        ]}
        value={tab}
        onValueChange={(value) => setTab(value as "payouts" | "recoveries")}
        ariaLabel="Chi trả và thu hồi"
      />

      {tab === "payouts" ? (
        <div className="space-y-4">
          <Tabs
            items={PAYOUT_TABS}
            value={payoutStatus}
            onValueChange={(value) => {
              setPayoutStatus(value as LandlordPayoutStatus | "all");
              setPayoutPage(1);
            }}
            variant="pill"
            ariaLabel="Lọc trạng thái chi trả"
          />

          {payoutsQuery.isError ? (
            <ErrorState
              title="Không tải được danh sách chi trả"
              error={payoutsQuery.error}
              onRetry={() => void payoutsQuery.refetch()}
            />
          ) : (
            <>
              <DataTable
                columns={payoutColumns}
                rows={payoutRows}
                rowKey={(row) => row.id}
                loading={payoutsQuery.isLoading}
                onRowClick={(row) => setSelectedPayoutId(row.id)}
                ariaLabel="Danh sách kỳ chi trả"
                empty={
                  <EmptyState
                    icon={
                      <Banknote
                        className="size-5"
                        strokeWidth={1.8}
                        aria-hidden
                      />
                    }
                    title="Chưa có kỳ chi trả"
                    description="Các kỳ chi trả doanh thu của bạn sẽ xuất hiện tại đây."
                  />
                }
              />
              {payoutPagination !== null && payoutPagination.total > 0 ? (
                <Pagination
                  page={payoutPage}
                  limit={PAGE_SIZE}
                  total={payoutPagination.total}
                  totalPages={payoutPagination.totalPages}
                  onPageChange={setPayoutPage}
                  itemLabel="kỳ chi trả"
                />
              ) : null}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <Tabs
            items={RECOVERY_TABS}
            value={recoveryStatus}
            onValueChange={(value) => {
              setRecoveryStatus(value as PayoutRecoveryStatus | "all");
              setRecoveryPage(1);
            }}
            variant="pill"
            ariaLabel="Lọc trạng thái thu hồi"
          />

          {recoveriesQuery.isError ? (
            <ErrorState
              title="Không tải được danh sách thu hồi"
              error={recoveriesQuery.error}
              onRetry={() => void recoveriesQuery.refetch()}
            />
          ) : (
            <>
              <DataTable
                columns={recoveryColumns}
                rows={recoveryRows}
                rowKey={(row) => row.id}
                loading={recoveriesQuery.isLoading}
                ariaLabel="Danh sách khoản thu hồi"
                empty={
                  <EmptyState
                    icon={
                      <Banknote
                        className="size-5"
                        strokeWidth={1.8}
                        aria-hidden
                      />
                    }
                    title="Chưa có khoản thu hồi"
                    description="Các khoản cần thu hồi phát sinh từ hoàn tiền sẽ xuất hiện tại đây."
                  />
                }
              />
              {recoveryPagination !== null && recoveryPagination.total > 0 ? (
                <Pagination
                  page={recoveryPage}
                  limit={PAGE_SIZE}
                  total={recoveryPagination.total}
                  totalPages={recoveryPagination.totalPages}
                  onPageChange={setRecoveryPage}
                  itemLabel="khoản thu hồi"
                />
              ) : null}
            </>
          )}
        </div>
      )}

      <Modal
        open={selectedPayoutId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedPayoutId(null);
        }}
        title={
          selected !== undefined
            ? `Chi tiết kỳ ${selected.payoutCode}`
            : "Chi tiết kỳ chi trả"
        }
        size="xl"
      >
        {payoutDetail.isPending ? (
          <p className="text-sm text-muted-foreground">Đang tải chi tiết…</p>
        ) : payoutDetail.isError ? (
          <ErrorState
            title="Không tải được chi tiết"
            error={payoutDetail.error}
          />
        ) : selected === undefined ? null : (
          <div className="space-y-5">
            <KeyValueList
              items={[
                { label: "Mã kỳ", value: selected.payoutCode, mono: true },
                {
                  label: "Trạng thái",
                  value: (
                    <StatusBadge
                      domain="landlord_payout"
                      status={selected.status}
                    />
                  ),
                },
                {
                  label: "Kỳ",
                  value: `${selected.periodStart} → ${selected.periodEnd}`,
                },
                {
                  label: "Tổng thu",
                  value: <MoneyText value={selected.grossAmount} />,
                },
                {
                  label: "Hoa hồng",
                  value: <MoneyText value={selected.commissionAmount} />,
                },
                {
                  label: "Khấu trừ thu hồi",
                  value: <MoneyText value={selected.recoveryDeduction} />,
                },
                {
                  label: "Thực nhận",
                  value: (
                    <MoneyText
                      value={selected.netAmount}
                      className="font-semibold"
                    />
                  ),
                },
                {
                  label: "Tài khoản nhận",
                  value: `${selected.receiverBankName ?? "—"} · ${selected.receiverAccountNumberMasked ?? "—"}`,
                },
                {
                  label: "Chủ tài khoản",
                  value: selected.receiverAccountHolder ?? "—",
                },
                { label: "Ghi chú", value: selected.note ?? "—" },
              ]}
            />

            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">
                Giao dịch trong kỳ ({selected.items.length})
              </h3>
              <DataTable
                columns={[
                  {
                    key: "payment",
                    header: "Giao dịch",
                    cell: (item) => (
                      <span className="font-mono text-xs">
                        {item.paymentCode}
                      </span>
                    ),
                  },
                  {
                    key: "amount",
                    header: "Số tiền",
                    align: "right",
                    cell: (item) => <MoneyText value={item.amount} />,
                  },
                  {
                    key: "commission",
                    header: "Hoa hồng",
                    align: "right",
                    cell: (item) => (
                      <span>
                        <MoneyText value={item.commissionAmount} />{" "}
                        <span className="text-xs text-muted-foreground">
                          ({item.commissionPercent}%)
                        </span>
                      </span>
                    ),
                  },
                  {
                    key: "net",
                    header: "Thực nhận",
                    align: "right",
                    cell: (item) => <MoneyText value={item.netAmount} />,
                  },
                ]}
                rows={selected.items}
                rowKey={(item) => item.id}
                ariaLabel="Giao dịch trong kỳ chi trả"
              />
            </section>

            {selected.recoveryItems.length > 0 ? (
              <section className="space-y-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Khấu trừ thu hồi ({selected.recoveryItems.length})
                </h3>
                <DataTable
                  columns={[
                    {
                      key: "refund",
                      header: "Hoàn tiền",
                      cell: (item) => (
                        <span className="font-mono text-xs">
                          {item.recovery.refundCode}
                        </span>
                      ),
                    },
                    {
                      key: "payment",
                      header: "Giao dịch",
                      cell: (item) => (
                        <span className="font-mono text-xs">
                          {item.recovery.paymentCode}
                        </span>
                      ),
                    },
                    {
                      key: "amount",
                      header: "Khấu trừ",
                      align: "right",
                      cell: (item) => <MoneyText value={item.amount} />,
                    },
                    {
                      key: "status",
                      header: "Trạng thái",
                      cell: (item) => (
                        <StatusBadge
                          domain="payout_recovery"
                          status={item.recovery.status}
                        />
                      ),
                    },
                  ]}
                  rows={selected.recoveryItems}
                  rowKey={(item) => item.id}
                  ariaLabel="Khoản thu hồi được khấu trừ"
                />
              </section>
            ) : null}
          </div>
        )}
      </Modal>
    </div>
  );
}
