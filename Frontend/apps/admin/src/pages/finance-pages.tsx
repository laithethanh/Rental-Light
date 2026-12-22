import { getApiErrorMessage } from "@repo/api-client";
import type {
  LandlordPayout,
  LandlordPayoutDetail,
  LandlordPayoutStatus,
  PaymentRefund,
  PaymentRefundStatus,
  PayoutRecovery,
  PayoutRecoveryStatus,
} from "@repo/types";
import {
  Button,
  DataTable,
  DateTimeText,
  EmptyState,
  ErrorState,
  FilterBar,
  KeyValueList,
  Modal,
  MoneyText,
  PageHeader,
  Pagination,
  StatusBadge,
  Tabs,
  TextField,
  Textarea,
  toast,
  type DataTableColumn,
  type KeyValueItem,
  type TabItem,
} from "@repo/ui";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";
import { financeApi } from "../lib/finance-api";
import { createIdempotencyKey } from "../lib/idempotency";

const PAGE_SIZE = 20;

const errorMessage = (error: unknown, fallback: string): string =>
  getApiErrorMessage(error, fallback);

function FinanceTabs<T extends string>({
  value,
  onChange,
  tabs,
}: {
  value: T;
  onChange: (next: T) => void;
  tabs: readonly TabItem[];
}) {
  return (
    <Tabs
      items={tabs}
      value={value}
      onValueChange={(next) => onChange(next as T)}
      ariaLabel="Lọc theo trạng thái"
    />
  );
}

const REFUND_TABS: readonly TabItem[] = [
  { value: "all", label: "Tất cả" },
  { value: "pending", label: "Chờ xử lý" },
  { value: "processing", label: "Đang xử lý" },
  { value: "success", label: "Thành công" },
  { value: "failed", label: "Thất bại" },
  { value: "canceled", label: "Đã hủy" },
];

const REFUND_NEXT_ACTIONS: Record<
  PaymentRefundStatus,
  Array<{ status: "processing" | "success" | "failed" | "canceled"; label: string }>
> = {
  pending: [
    { status: "processing", label: "Bắt đầu xử lý" },
    { status: "canceled", label: "Hủy" },
  ],
  processing: [
    { status: "success", label: "Xác nhận thành công" },
    { status: "failed", label: "Đánh dấu thất bại" },
  ],
  success: [],
  failed: [],
  canceled: [],
};

export function PaymentRefundsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"all" | PaymentRefundStatus>("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<PaymentRefund | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [paymentId, setPaymentId] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");

  const query = useQuery({
    queryKey: ["admin", "payment-refunds", { status, page }],
    queryFn: () =>
      financeApi.listRefunds({
        page,
        limit: PAGE_SIZE,
        status: status === "all" ? undefined : status,
      }),
    placeholderData: keepPreviousData,
  });

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["admin", "payment-refunds"] });

  const createMutation = useMutation({
    mutationFn: () =>
      financeApi.createRefund(
        {
          paymentId: Number(paymentId),
          reason: reason.trim(),
          note: note.trim() === "" ? undefined : note.trim(),
        },
        createIdempotencyKey(),
      ),
    onSuccess: () => {
      toast.success("Đã tạo yêu cầu hoàn tiền.");
      setCreateOpen(false);
      setPaymentId("");
      setReason("");
      setNote("");
      void refresh();
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Không thể tạo yêu cầu hoàn tiền."));
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({
      refundId,
      nextStatus,
    }: {
      refundId: number;
      nextStatus: "processing" | "success" | "failed" | "canceled";
    }) => financeApi.updateRefundStatus(refundId, { status: nextStatus }),
    onSuccess: (updated) => {
      toast.success("Đã cập nhật trạng thái hoàn tiền.");
      setSelected(updated);
      void refresh();
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Không thể cập nhật hoàn tiền."));
    },
  });

  const rows = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const columns: DataTableColumn<PaymentRefund>[] = [
    {
      key: "code",
      header: "Mã",
      width: "150px",
      cell: (refund) => (
        <div className="space-y-0.5">
          <p className="font-mono text-xs font-medium text-foreground">
            {refund.refundCode}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            #{refund.id}
          </p>
        </div>
      ),
    },
    {
      key: "payment",
      header: "Giao dịch",
      width: "180px",
      cell: (refund) => (
        <div className="space-y-0.5">
          <p className="font-mono text-xs font-medium text-foreground">
            {refund.payment.paymentCode}
          </p>
          <p className="text-xs text-muted-foreground">
            {refund.payment.payer.fullName ?? `#${refund.payment.payer.id}`}
          </p>
        </div>
      ),
    },
    {
      key: "amount",
      header: "Số tiền",
      width: "130px",
      align: "right",
      cell: (refund) => <MoneyText value={refund.amount} />,
    },
    {
      key: "reason",
      header: "Lý do",
      cell: (refund) => (
        <p className="line-clamp-2 max-w-[280px] text-sm text-foreground">
          {refund.reason}
        </p>
      ),
    },
    {
      key: "status",
      header: "Trạng thái",
      width: "140px",
      cell: (refund) => (
        <StatusBadge domain="payment_refund" status={refund.status} />
      ),
    },
    {
      key: "createdAt",
      header: "Tạo lúc",
      width: "130px",
      cell: (refund) => (
        <DateTimeText
          value={refund.createdAt}
          mode="absolute"
          className="text-xs text-muted-foreground"
        />
      ),
    },
  ];

  const detailItems: KeyValueItem[] = selected === null ? [] : [
    { label: "Mã hoàn tiền", value: selected.refundCode, mono: true },
    {
      label: "Trạng thái",
      value: <StatusBadge domain="payment_refund" status={selected.status} />,
    },
    { label: "Số tiền", value: <MoneyText value={selected.amount} /> },
    { label: "Giao dịch", value: selected.payment.paymentCode, mono: true },
    {
      label: "Người thanh toán",
      value: `${selected.payment.payer.fullName ?? "—"} · ${selected.payment.payer.phone ?? "—"}`,
    },
    { label: "Chủ trọ", value: selected.payment.landlord.fullName ?? "—" },
    { label: "Lý do", value: selected.reason },
    { label: "Ghi chú", value: selected.note ?? "—" },
    {
      label: "Người xử lý",
      value: selected.processor?.fullName ?? "—",
    },
    {
      label: "Hoàn tất lúc",
      value: selected.completedAt === null ? "—" : (
        <DateTimeText value={selected.completedAt} mode="absolute" />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Hoàn tiền"
        description="Tạo và theo dõi yêu cầu hoàn tiền toàn phần cho giao dịch hóa đơn."
        actions={
          <Button onClick={() => setCreateOpen(true)}>Tạo hoàn tiền</Button>
        }
      />

      <FinanceTabs
        value={status}
        onChange={(next) => {
          setStatus(next);
          setPage(1);
        }}
        tabs={REFUND_TABS}
      />

      <FilterBar>
        <p className="text-sm text-muted-foreground">
          {query.isPending
            ? "Đang tải…"
            : `Tìm thấy ${pagination?.total ?? rows.length} yêu cầu hoàn tiền.`}
        </p>
      </FilterBar>

      {query.isError ? (
        <ErrorState
          title="Không tải được danh sách hoàn tiền"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(refund) => refund.id}
            loading={query.isPending}
            onRowClick={setSelected}
            ariaLabel="Danh sách yêu cầu hoàn tiền"
            empty={
              <EmptyState
                title="Chưa có yêu cầu hoàn tiền"
                description="Các yêu cầu hoàn tiền sẽ xuất hiện tại đây."
              />
            }
          />
          {pagination !== null && pagination.totalPages > 1 ? (
            <Pagination
              page={page}
              limit={PAGE_SIZE}
              total={pagination.total}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
            />
          ) : null}
        </>
      )}

      <Modal
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={selected === null ? "Chi tiết hoàn tiền" : `Hoàn tiền ${selected.refundCode}`}
        size="lg"
        footer={
          selected === null ? undefined : (
            <div className="flex flex-wrap gap-2">
              {REFUND_NEXT_ACTIONS[selected.status].map((action) => (
                <Button
                  key={action.status}
                  variant={action.status === "canceled" || action.status === "failed" ? "destructive" : "primary"}
                  loading={statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({
                      refundId: selected.id,
                      nextStatus: action.status,
                    })
                  }
                >
                  {action.label}
                </Button>
              ))}
            </div>
          )
        }
      >
        <KeyValueList items={detailItems} />
      </Modal>

      <Modal
        open={createOpen}
        onOpenChange={(open) => {
          if (!createMutation.isPending) setCreateOpen(open);
        }}
        title="Tạo yêu cầu hoàn tiền"
        description="Chỉ áp dụng cho giao dịch hóa đơn thành công, không phải cọc hoặc bù trừ cọc."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={createMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              loading={createMutation.isPending}
              disabled={
                !Number.isInteger(Number(paymentId)) ||
                Number(paymentId) <= 0 ||
                reason.trim() === ""
              }
              onClick={() => createMutation.mutate()}
            >
              Tạo yêu cầu
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextField
            label="ID giao dịch"
            type="number"
            min={1}
            value={paymentId}
            onChange={(event) => setPaymentId(event.target.value)}
            placeholder="Ví dụ: 123"
            required
          />
          <TextField
            label="Lý do hoàn tiền"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            required
          />
          <Textarea
            label="Ghi chú"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            optional
          />
        </div>
      </Modal>
    </div>
  );
}

const PAYOUT_TABS: readonly TabItem[] = [
  { value: "all", label: "Tất cả" },
  { value: "pending", label: "Chờ xử lý" },
  { value: "processing", label: "Đang chuyển" },
  { value: "paid", label: "Đã chi trả" },
  { value: "failed", label: "Thất bại" },
  { value: "canceled", label: "Đã hủy" },
];

const PAYOUT_NEXT_ACTIONS: Record<
  LandlordPayoutStatus,
  Array<{ status: "processing" | "paid" | "failed" | "canceled" | "pending"; label: string }>
> = {
  pending: [
    { status: "processing", label: "Bắt đầu chuyển" },
    { status: "canceled", label: "Hủy kỳ chi trả" },
  ],
  processing: [
    { status: "paid", label: "Xác nhận đã trả" },
    { status: "failed", label: "Thất bại" },
  ],
  failed: [{ status: "pending", label: "Mở lại" }],
  paid: [],
  canceled: [],
};

export function PayoutsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"all" | LandlordPayoutStatus>("all");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [landlordId, setLandlordId] = useState("");
  const [note, setNote] = useState("");

  const query = useQuery({
    queryKey: ["admin", "payouts", { status, page }],
    queryFn: () =>
      financeApi.listPayouts({
        page,
        limit: PAGE_SIZE,
        status: status === "all" ? undefined : status,
      }),
    placeholderData: keepPreviousData,
  });

  const detail = useQuery({
    queryKey: ["admin", "payout", selectedId],
    queryFn: () => financeApi.getPayout(selectedId as number),
    enabled: selectedId !== null,
  });

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["admin", "payouts"] });

  const createMutation = useMutation({
    mutationFn: () =>
      financeApi.createPayout(
        Number(landlordId),
        { note: note.trim() === "" ? undefined : note.trim() },
        createIdempotencyKey(),
      ),
    onSuccess: (result) => {
      toast.success("Đã tạo kỳ chi trả.");
      setCreateOpen(false);
      setLandlordId("");
      setNote("");
      setSelectedId(result.payout.id);
      void refresh();
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Không thể tạo kỳ chi trả."));
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({
      payoutId,
      nextStatus,
    }: {
      payoutId: number;
      nextStatus: "processing" | "paid" | "failed" | "canceled" | "pending";
    }) => financeApi.updatePayoutStatus(payoutId, { status: nextStatus }),
    onSuccess: (updated) => {
      toast.success("Đã cập nhật kỳ chi trả.");
      queryClient.setQueryData(["admin", "payout", updated.id], updated);
      void refresh();
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Không thể cập nhật kỳ chi trả."));
    },
  });

  const rows = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;
  const selected: LandlordPayoutDetail | undefined = detail.data;

  const columns: DataTableColumn<LandlordPayout>[] = [
    {
      key: "code",
      header: "Mã kỳ",
      width: "150px",
      cell: (payout) => (
        <div className="space-y-0.5">
          <p className="font-mono text-xs font-medium text-foreground">
            {payout.payoutCode}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            #{payout.id}
          </p>
        </div>
      ),
    },
    {
      key: "landlord",
      header: "Chủ trọ",
      width: "180px",
      cell: (payout) => (
        <div className="space-y-0.5">
          <p className="truncate text-sm font-medium text-foreground">
            {payout.landlord.fullName ?? `#${payout.landlordId}`}
          </p>
          <p className="text-xs text-muted-foreground">
            {payout.landlord.phone ?? "—"}
          </p>
        </div>
      ),
    },
    {
      key: "period",
      header: "Kỳ",
      width: "170px",
      cell: (payout) => (
        <p className="text-xs text-muted-foreground">
          {payout.periodStart} → {payout.periodEnd}
        </p>
      ),
    },
    {
      key: "gross",
      header: "Tổng thu",
      width: "120px",
      align: "right",
      cell: (payout) => <MoneyText value={payout.grossAmount} />,
    },
    {
      key: "net",
      header: "Thực nhận",
      width: "130px",
      align: "right",
      cell: (payout) => <MoneyText value={payout.netAmount} />,
    },
    {
      key: "status",
      header: "Trạng thái",
      width: "130px",
      cell: (payout) => (
        <StatusBadge domain="landlord_payout" status={payout.status} />
      ),
    },
    {
      key: "createdAt",
      header: "Tạo lúc",
      width: "130px",
      cell: (payout) => (
        <DateTimeText
          value={payout.createdAt}
          mode="absolute"
          className="text-xs text-muted-foreground"
        />
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Chi trả chủ trọ"
        description="Tạo kỳ chi trả, theo dõi hoa hồng và trạng thái chuyển tiền cho chủ trọ."
        actions={<Button onClick={() => setCreateOpen(true)}>Tạo kỳ chi trả</Button>}
      />

      <FinanceTabs
        value={status}
        onChange={(next) => {
          setStatus(next);
          setPage(1);
        }}
        tabs={PAYOUT_TABS}
      />

      <FilterBar>
        <p className="text-sm text-muted-foreground">
          {query.isPending
            ? "Đang tải…"
            : `Tìm thấy ${pagination?.total ?? rows.length} kỳ chi trả.`}
        </p>
      </FilterBar>

      {query.isError ? (
        <ErrorState
          title="Không tải được danh sách chi trả"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(payout) => payout.id}
            loading={query.isPending}
            onRowClick={(payout) => setSelectedId(payout.id)}
            ariaLabel="Danh sách kỳ chi trả"
            empty={
              <EmptyState
                title="Chưa có kỳ chi trả"
                description="Các kỳ chi trả sẽ xuất hiện tại đây."
              />
            }
          />
          {pagination !== null && pagination.totalPages > 1 ? (
            <Pagination
              page={page}
              limit={PAGE_SIZE}
              total={pagination.total}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
            />
          ) : null}
        </>
      )}

      <Modal
        open={selectedId !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedId(null);
        }}
        title={selected === undefined ? "Chi tiết kỳ chi trả" : `Kỳ chi trả ${selected.payoutCode}`}
        size="2xl"
        footer={
          selected === undefined ? undefined : (
            <div className="flex flex-wrap gap-2">
              {PAYOUT_NEXT_ACTIONS[selected.status].map((action) => (
                <Button
                  key={action.status}
                  variant={
                    action.status === "canceled" || action.status === "failed"
                      ? "destructive"
                      : "primary"
                  }
                  loading={statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({
                      payoutId: selected.id,
                      nextStatus: action.status,
                    })
                  }
                >
                  {action.label}
                </Button>
              ))}
            </div>
          )
        }
      >
        {detail.isPending ? (
          <p className="text-sm text-muted-foreground">Đang tải chi tiết…</p>
        ) : detail.isError ? (
          <ErrorState
            title="Không tải được chi tiết"
            error={detail.error}
          />
        ) : selected === undefined ? null : (
          <div className="space-y-5">
            <KeyValueList
              items={[
                { label: "Mã kỳ", value: selected.payoutCode, mono: true },
                {
                  label: "Trạng thái",
                  value: (
                    <StatusBadge domain="landlord_payout" status={selected.status} />
                  ),
                },
                { label: "Chủ trọ", value: selected.landlord.fullName ?? "—" },
                { label: "Kỳ", value: `${selected.periodStart} → ${selected.periodEnd}` },
                { label: "Tổng thu", value: <MoneyText value={selected.grossAmount} /> },
                {
                  label: "Hoa hồng",
                  value: <MoneyText value={selected.commissionAmount} />,
                },
                {
                  label: "Khấu trừ thu hồi",
                  value: <MoneyText value={selected.recoveryDeduction} />,
                },
                { label: "Thực nhận", value: <MoneyText value={selected.netAmount} /> },
                {
                  label: "Ngân hàng",
                  value: `${selected.receiverBankName ?? "—"} · ${selected.receiverAccountNumberMasked ?? "—"}`,
                },
                { label: "Chủ tài khoản", value: selected.receiverAccountHolder ?? "—" },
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
                      <span className="font-mono text-xs">{item.paymentCode}</span>
                    ),
                  },
                  {
                    key: "payer",
                    header: "Người trả",
                    cell: (item) => item.payer.fullName ?? "—",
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

      <Modal
        open={createOpen}
        onOpenChange={(open) => {
          if (!createMutation.isPending) setCreateOpen(open);
        }}
        title="Tạo kỳ chi trả"
        description="Gom toàn bộ giao dịch đủ điều kiện hiện tại của chủ trọ vào một kỳ chi trả."
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={createMutation.isPending}
            >
              Hủy
            </Button>
            <Button
              loading={createMutation.isPending}
              disabled={
                !Number.isInteger(Number(landlordId)) || Number(landlordId) <= 0
              }
              onClick={() => createMutation.mutate()}
            >
              Tạo kỳ chi trả
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextField
            label="ID chủ trọ"
            type="number"
            min={1}
            value={landlordId}
            onChange={(event) => setLandlordId(event.target.value)}
            placeholder="Ví dụ: 45"
            required
          />
          <Textarea
            label="Ghi chú"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={500}
            optional
          />
        </div>
      </Modal>
    </div>
  );
}

const RECOVERY_TABS: readonly TabItem[] = [
  { value: "all", label: "Tất cả" },
  { value: "pending", label: "Chờ thu hồi" },
  { value: "recovered", label: "Đã thu đủ" },
  { value: "failed", label: "Thất bại" },
  { value: "canceled", label: "Đã hủy" },
];

const RECOVERY_NEXT_ACTIONS: Record<
  PayoutRecoveryStatus,
  Array<{ status: "recovered" | "failed" | "canceled"; label: string }>
> = {
  pending: [
    { status: "recovered", label: "Ghi nhận thu đủ" },
    { status: "failed", label: "Thất bại" },
    { status: "canceled", label: "Hủy" },
  ],
  recovered: [],
  failed: [],
  canceled: [],
};

export function PayoutRecoveriesPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<"all" | PayoutRecoveryStatus>("all");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<PayoutRecovery | null>(null);

  const query = useQuery({
    queryKey: ["admin", "payout-recoveries", { status, page }],
    queryFn: () =>
      financeApi.listRecoveries({
        page,
        limit: PAGE_SIZE,
        status: status === "all" ? undefined : status,
      }),
    placeholderData: keepPreviousData,
  });

  const statusMutation = useMutation({
    mutationFn: ({
      recoveryId,
      nextStatus,
    }: {
      recoveryId: number;
      nextStatus: "recovered" | "failed" | "canceled";
    }) => financeApi.updateRecoveryStatus(recoveryId, { status: nextStatus }),
    onSuccess: (updated) => {
      toast.success("Đã cập nhật khoản thu hồi.");
      setSelected(updated);
      void queryClient.invalidateQueries({
        queryKey: ["admin", "payout-recoveries"],
      });
    },
    onError: (error) => {
      toast.error(errorMessage(error, "Không thể cập nhật khoản thu hồi."));
    },
  });

  const rows = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const columns: DataTableColumn<PayoutRecovery>[] = [
    {
      key: "id",
      header: "ID",
      width: "70px",
      cell: (recovery) => (
        <span className="font-mono text-xs font-medium">#{recovery.id}</span>
      ),
    },
    {
      key: "landlord",
      header: "Chủ trọ",
      width: "180px",
      cell: (recovery) => (
        <div className="space-y-0.5">
          <p className="truncate text-sm font-medium text-foreground">
            {recovery.landlord.fullName ?? `#${recovery.landlordId}`}
          </p>
          <p className="text-xs text-muted-foreground">
            {recovery.landlord.phone ?? "—"}
          </p>
        </div>
      ),
    },
    {
      key: "refund",
      header: "Hoàn tiền",
      width: "160px",
      cell: (recovery) => (
        <div className="space-y-0.5">
          <p className="font-mono text-xs font-medium">
            {recovery.refund.refundCode}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {recovery.payment.paymentCode}
          </p>
        </div>
      ),
    },
    {
      key: "amount",
      header: "Cần thu",
      width: "120px",
      align: "right",
      cell: (recovery) => <MoneyText value={recovery.amount} />,
    },
    {
      key: "recovered",
      header: "Đã thu",
      width: "120px",
      align: "right",
      cell: (recovery) => <MoneyText value={recovery.recoveredAmount} />,
    },
    {
      key: "status",
      header: "Trạng thái",
      width: "140px",
      cell: (recovery) => (
        <StatusBadge domain="payout_recovery" status={recovery.status} />
      ),
    },
    {
      key: "payout",
      header: "Kỳ chi trả",
      width: "150px",
      cell: (recovery) => (
        <span className="font-mono text-xs">{recovery.payout.payoutCode}</span>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Thu hồi hoàn tiền"
        description="Theo dõi các khoản hoàn tiền cần thu lại từ chủ trọ sau khi kỳ chi trả đã được thanh toán."
      />

      <FinanceTabs
        value={status}
        onChange={(next) => {
          setStatus(next);
          setPage(1);
        }}
        tabs={RECOVERY_TABS}
      />

      <FilterBar>
        <p className="text-sm text-muted-foreground">
          {query.isPending
            ? "Đang tải…"
            : `Tìm thấy ${pagination?.total ?? rows.length} khoản thu hồi.`}
        </p>
      </FilterBar>

      {query.isError ? (
        <ErrorState
          title="Không tải được khoản thu hồi"
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rows}
            rowKey={(recovery) => recovery.id}
            loading={query.isPending}
            onRowClick={setSelected}
            ariaLabel="Danh sách khoản thu hồi"
            empty={
              <EmptyState
                title="Chưa có khoản thu hồi"
                description="Các khoản thu hồi sẽ xuất hiện khi hoàn tiền thành công sau kỳ chi trả đã trả."
              />
            }
          />
          {pagination !== null && pagination.totalPages > 1 ? (
            <Pagination
              page={page}
              limit={PAGE_SIZE}
              total={pagination.total}
              totalPages={pagination.totalPages}
              onPageChange={setPage}
            />
          ) : null}
        </>
      )}

      <Modal
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={selected === null ? "Chi tiết khoản thu hồi" : `Khoản thu hồi #${selected.id}`}
        size="lg"
        footer={
          selected === null ? undefined : (
            <div className="flex flex-wrap gap-2">
              {RECOVERY_NEXT_ACTIONS[selected.status].map((action) => (
                <Button
                  key={action.status}
                  variant={
                    action.status === "failed" || action.status === "canceled"
                      ? "destructive"
                      : "primary"
                  }
                  loading={statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({
                      recoveryId: selected.id,
                      nextStatus: action.status,
                    })
                  }
                >
                  {action.label}
                </Button>
              ))}
            </div>
          )
        }
      >
        {selected === null ? null : (
          <KeyValueList
            items={[
              {
                label: "Trạng thái",
                value: (
                  <StatusBadge domain="payout_recovery" status={selected.status} />
                ),
              },
              { label: "Chủ trọ", value: selected.landlord.fullName ?? "—" },
              { label: "Hoàn tiền", value: selected.refund.refundCode, mono: true },
              { label: "Giao dịch", value: selected.payment.paymentCode, mono: true },
              { label: "Số tiền cần thu", value: <MoneyText value={selected.amount} /> },
              {
                label: "Đã thu",
                value: <MoneyText value={selected.recoveredAmount} />,
              },
              { label: "Kỳ chi trả", value: selected.payout.payoutCode, mono: true },
              {
                label: "Người xử lý",
                value: selected.processor?.fullName ?? "—",
              },
              {
                label: "Xử lý lúc",
                value:
                  selected.processedAt === null ? (
                    "—"
                  ) : (
                    <DateTimeText value={selected.processedAt} mode="absolute" />
                  ),
              },
              { label: "Ghi chú", value: selected.note ?? "—" },
            ]}
          />
        )}
      </Modal>
    </div>
  );
}
