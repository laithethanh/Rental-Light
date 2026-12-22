import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  AdminBillDetail,
  AdminBillListItem,
  AdminContractDetail,
  AdminContractListItem,
  AdminDepositDetail,
  AdminDepositListItem,
  AdminMaintenanceDetail,
  AdminMaintenanceListItem,
  AdminPaymentDetail,
  AdminPaymentListItem,
  AdminSettlementDetail,
  AdminSettlementListItem,
  BillDetailRow,
  BillUsageRow,
  StatusDomain,
} from "@repo/types";
import type { PaginatedResult } from "@repo/api-client";
import {
  BILL_STATUSES,
  CONTRACT_STATUSES,
  DEPOSIT_STATUSES,
  MAINTENANCE_STATUSES,
  PAYMENT_STATUSES,
  SETTLEMENT_STATUSES,
} from "@repo/types";
import {
  formatDate,
  formatDateTime,
  formatMonthYear,
  getStatusMeta,
} from "@repo/formatters";
import {
  DataTable,
  type DataTableColumn,
  EmptyState,
  ErrorState,
  KeyValueList,
  type KeyValueItem,
  Modal,
  MoneyText,
  PageHeader,
  Pagination,
  StatusBadge,
  Tabs,
  type TabItem,
} from "@repo/ui";
import { adminOperationsApi } from "../lib/admin-operations-api";

const PAGE_SIZE = 20;

export type AdminOperationsResource =
  | "payments"
  | "contracts"
  | "deposits"
  | "settlements"
  | "maintenance"
  | "bills";

type AdminRow =
  | AdminPaymentListItem
  | AdminContractListItem
  | AdminDepositListItem
  | AdminSettlementListItem
  | AdminMaintenanceListItem
  | AdminBillListItem;

type AdminDetail =
  | AdminPaymentDetail
  | AdminContractDetail
  | AdminDepositDetail
  | AdminSettlementDetail
  | AdminMaintenanceDetail
  | AdminBillDetail;

interface ResourceConfig {
  title: string;
  description: string;
  domain: StatusDomain;
  statuses: readonly string[];
}

const RESOURCE_CONFIG: Record<AdminOperationsResource, ResourceConfig> = {
  payments: {
    title: "Giao dịch thanh toán",
    description:
      "Theo dõi giao dịch thanh toán tiền cọc, tiền thuê và hoàn tiền trên toàn hệ thống.",
    domain: "payment",
    statuses: PAYMENT_STATUSES,
  },
  contracts: {
    title: "Hợp đồng thuê",
    description: "Tra cứu hợp đồng thuê, các bên và thời hạn hợp đồng.",
    domain: "contract",
    statuses: CONTRACT_STATUSES,
  },
  deposits: {
    title: "Tiền cọc",
    description: "Theo dõi yêu cầu giữ chỗ và tiền cọc của người thuê.",
    domain: "deposit",
    statuses: DEPOSIT_STATUSES,
  },
  settlements: {
    title: "Quyết toán hợp đồng",
    description: "Theo dõi các bản quyết toán khi kết thúc hợp đồng.",
    domain: "settlement",
    statuses: SETTLEMENT_STATUSES,
  },
  maintenance: {
    title: "Yêu cầu bảo trì",
    description: "Theo dõi yêu cầu sửa chữa, bảo trì phát sinh từ các phòng thuê.",
    domain: "maintenance",
    statuses: MAINTENANCE_STATUSES,
  },
  bills: {
    title: "Hóa đơn tiền thuê",
    description: "Tra cứu hóa đơn, công nợ và tình trạng thanh toán của các phòng.",
    domain: "bill",
    statuses: BILL_STATUSES,
  },
};

const personText = (name: string | null | undefined, phone?: string | null) => {
  const displayName = name ?? "—";
  return phone ? `${displayName} · ${phone}` : displayName;
};

const addressText = (
  houseName?: string | null,
) => houseName ?? "—";

const listByResource = (
  resource: AdminOperationsResource,
  params: { page: number; limit: number; status?: string },
): Promise<PaginatedResult<AdminRow>> => {
  switch (resource) {
    case "payments":
      return adminOperationsApi.listPayments(params);
    case "contracts":
      return adminOperationsApi.listContracts(params);
    case "deposits":
      return adminOperationsApi.listDeposits(params);
    case "settlements":
      return adminOperationsApi.listSettlements(params);
    case "maintenance":
      return adminOperationsApi.listMaintenance(params);
    case "bills":
      return adminOperationsApi.listBills(params);
  }
};

const fetchDetail = (
  resource: AdminOperationsResource,
  id: number,
): Promise<AdminDetail> => {
  switch (resource) {
    case "payments":
      return adminOperationsApi.getPayment(id);
    case "contracts":
      return adminOperationsApi.getContract(id);
    case "deposits":
      return adminOperationsApi.getDeposit(id);
    case "settlements":
      return adminOperationsApi.getSettlement(id);
    case "maintenance":
      return adminOperationsApi.getMaintenance(id);
    case "bills":
      return adminOperationsApi.getBill(id);
  }
};

/* ------------------------------ Tables ------------------------------ */

function PaymentsTable({
  rows,
  loading,
  onSelect,
}: {
  rows: AdminPaymentListItem[];
  loading: boolean;
  onSelect: (row: AdminPaymentListItem) => void;
}) {
  const columns: DataTableColumn<AdminPaymentListItem>[] = [
    {
      key: "code",
      header: "Mã giao dịch",
      cell: (row) => <span className="font-mono text-xs">{row.paymentCode}</span>,
    },
    {
      key: "payer",
      header: "Người trả",
      cell: (row) => personText(row.payer.fullName, row.payer.phone),
    },
    {
      key: "landlord",
      header: "Chủ trọ",
      cell: (row) => personText(row.landlord.fullName, row.landlord.phone),
      hideBelow: "md",
    },
    {
      key: "room",
      header: "Phòng",
      cell: (row) =>
        row.room
          ? `${row.room.roomNumber}${row.room.house ? ` · ${addressText(row.room.house.name)}` : ""}`
          : "—",
      hideBelow: "lg",
    },
    {
      key: "amount",
      header: "Số tiền",
      align: "right",
      cell: (row) => <MoneyText value={row.amount} />,
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => <StatusBadge domain="payment" status={row.status} />,
    },
    {
      key: "created",
      header: "Thời điểm tạo",
      cell: (row) => formatDateTime(row.createdAt),
      hideBelow: "lg",
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      loading={loading}
      onRowClick={onSelect}
      ariaLabel="Danh sách giao dịch thanh toán"
      empty={
        <EmptyState
          title="Chưa có giao dịch thanh toán"
          description="Các giao dịch thanh toán sẽ xuất hiện tại đây."
        />
      }
    />
  );
}

function ContractsTable({
  rows,
  loading,
  onSelect,
}: {
  rows: AdminContractListItem[];
  loading: boolean;
  onSelect: (row: AdminContractListItem) => void;
}) {
  const columns: DataTableColumn<AdminContractListItem>[] = [
    {
      key: "code",
      header: "Mã hợp đồng",
      cell: (row) => (
        <span className="font-mono text-xs">{row.contractCode}</span>
      ),
    },
    {
      key: "tenant",
      header: "Người thuê",
      cell: (row) => personText(row.tenant.fullName, row.tenant.phone),
    },
    {
      key: "landlord",
      header: "Chủ trọ",
      cell: (row) => personText(row.landlord.fullName, row.landlord.phone),
      hideBelow: "md",
    },
    {
      key: "room",
      header: "Phòng",
      cell: (row) =>
        `${row.room.roomNumber}${row.room.house ? ` · ${addressText(row.room.house.name)}` : ""}`,
      hideBelow: "lg",
    },
    {
      key: "rent",
      header: "Tiền thuê/tháng",
      align: "right",
      cell: (row) => <MoneyText value={row.monthlyRent} />,
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => <StatusBadge domain="contract" status={row.status} />,
    },
    {
      key: "period",
      header: "Thời hạn",
      cell: (row) =>
        `${formatDate(row.startDate)} - ${row.endDate ? formatDate(row.endDate) : "Không xác định"}`,
      hideBelow: "lg",
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      loading={loading}
      onRowClick={onSelect}
      ariaLabel="Danh sách hợp đồng thuê"
      empty={
        <EmptyState
          title="Chưa có hợp đồng"
          description="Các hợp đồng thuê sẽ xuất hiện tại đây."
        />
      }
    />
  );
}

function DepositsTable({
  rows,
  loading,
  onSelect,
}: {
  rows: AdminDepositListItem[];
  loading: boolean;
  onSelect: (row: AdminDepositListItem) => void;
}) {
  const columns: DataTableColumn<AdminDepositListItem>[] = [
    {
      key: "code",
      header: "Mã cọc",
      cell: (row) => <span className="font-mono text-xs">{row.depositCode}</span>,
    },
    {
      key: "tenant",
      header: "Người thuê",
      cell: (row) => personText(row.tenant.fullName, row.tenant.phone),
    },
    {
      key: "room",
      header: "Phòng",
      cell: (row) =>
        `${row.room.roomNumber} · ${addressText(row.room.house.name)}`,
      hideBelow: "md",
    },
    {
      key: "amount",
      header: "Số tiền cọc",
      align: "right",
      cell: (row) => <MoneyText value={row.amount} />,
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => <StatusBadge domain="deposit" status={row.status} />,
    },
    {
      key: "expires",
      header: "Hết hạn giữ chỗ",
      cell: (row) => formatDateTime(row.expiredAt),
      hideBelow: "lg",
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      loading={loading}
      onRowClick={onSelect}
      ariaLabel="Danh sách tiền cọc"
      empty={
        <EmptyState
          title="Chưa có tiền cọc"
          description="Các yêu cầu giữ chỗ và tiền cọc sẽ xuất hiện tại đây."
        />
      }
    />
  );
}

function SettlementsTable({
  rows,
  loading,
  onSelect,
}: {
  rows: AdminSettlementListItem[];
  loading: boolean;
  onSelect: (row: AdminSettlementListItem) => void;
}) {
  const columns: DataTableColumn<AdminSettlementListItem>[] = [
    {
      key: "contract",
      header: "Hợp đồng",
      cell: (row) => (
        <span className="font-mono text-xs">{row.contractCode}</span>
      ),
    },
    {
      key: "tenant",
      header: "Người thuê",
      cell: (row) => personText(row.tenantName, row.tenantPhone),
    },
    {
      key: "landlord",
      header: "Chủ trọ",
      cell: (row) => personText(row.landlordName, row.landlordPhone),
      hideBelow: "md",
    },
    {
      key: "room",
      header: "Phòng",
      cell: (row) => `${row.roomNumber} · ${addressText(row.houseName)}`,
      hideBelow: "lg",
    },
    {
      key: "refund",
      header: "Hoàn cho khách",
      align: "right",
      cell: (row) => <MoneyText value={row.refundAmount} />,
    },
    {
      key: "due",
      header: "Khách còn nợ",
      align: "right",
      cell: (row) => <MoneyText value={row.amountDue} />,
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => (
        <StatusBadge domain="settlement" status={row.status} />
      ),
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      loading={loading}
      onRowClick={onSelect}
      ariaLabel="Danh sách quyết toán hợp đồng"
      empty={
        <EmptyState
          title="Chưa có quyết toán"
          description="Các bản quyết toán hợp đồng sẽ xuất hiện tại đây."
        />
      }
    />
  );
}

function MaintenanceTable({
  rows,
  loading,
  onSelect,
}: {
  rows: AdminMaintenanceListItem[];
  loading: boolean;
  onSelect: (row: AdminMaintenanceListItem) => void;
}) {
  const columns: DataTableColumn<AdminMaintenanceListItem>[] = [
    {
      key: "title",
      header: "Tiêu đề",
      cell: (row) => (
        <span className="font-medium text-foreground">{row.title}</span>
      ),
    },
    {
      key: "tenant",
      header: "Người thuê",
      cell: (row) => personText(row.tenantName, row.tenantPhone),
    },
    {
      key: "room",
      header: "Phòng",
      cell: (row) => `${row.roomNumber} · ${addressText(row.houseName)}`,
      hideBelow: "md",
    },
    {
      key: "priority",
      header: "Độ ưu tiên",
      cell: (row) => (
        <StatusBadge domain="maintenance_priority" status={row.priority} />
      ),
      hideBelow: "lg",
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => (
        <StatusBadge domain="maintenance" status={row.status} />
      ),
    },
    {
      key: "created",
      header: "Thời điểm tạo",
      cell: (row) => formatDateTime(row.createdAt),
      hideBelow: "lg",
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      loading={loading}
      onRowClick={onSelect}
      ariaLabel="Danh sách yêu cầu bảo trì"
      empty={
        <EmptyState
          title="Chưa có yêu cầu bảo trì"
          description="Các yêu cầu sửa chữa, bảo trì sẽ xuất hiện tại đây."
        />
      }
    />
  );
}

function BillsTable({
  rows,
  loading,
  onSelect,
}: {
  rows: AdminBillListItem[];
  loading: boolean;
  onSelect: (row: AdminBillListItem) => void;
}) {
  const columns: DataTableColumn<AdminBillListItem>[] = [
    {
      key: "code",
      header: "Mã hóa đơn",
      cell: (row) => <span className="font-mono text-xs">{row.billCode}</span>,
    },
    {
      key: "contract",
      header: "Hợp đồng",
      cell: (row) => (
        <span className="font-mono text-xs">{row.contractCode}</span>
      ),
      hideBelow: "md",
    },
    {
      key: "tenant",
      header: "Người thuê",
      cell: (row) => personText(row.tenantFullName, row.tenantPhone),
    },
    {
      key: "room",
      header: "Phòng",
      cell: (row) => `${row.roomNumber} · ${addressText(row.houseName)}`,
      hideBelow: "lg",
    },
    {
      key: "period",
      header: "Kỳ",
      cell: (row) => formatMonthYear(row.month, row.year),
      hideBelow: "lg",
    },
    {
      key: "total",
      header: "Tổng tiền",
      align: "right",
      cell: (row) => <MoneyText value={row.totalAmount} />,
    },
    {
      key: "status",
      header: "Trạng thái",
      cell: (row) => <StatusBadge domain="bill" status={row.status} />,
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      loading={loading}
      onRowClick={onSelect}
      ariaLabel="Danh sách hóa đơn"
      empty={
        <EmptyState
          title="Chưa có hóa đơn"
          description="Các hóa đơn tiền thuê sẽ xuất hiện tại đây."
        />
      }
    />
  );
}

/* ------------------------------ Details ------------------------------ */

function PaymentDetail({ payment }: { payment: AdminPaymentDetail }) {
  const items: KeyValueItem[] = [
    { label: "Mã giao dịch", value: payment.paymentCode, mono: true },
    {
      label: "Trạng thái",
      value: <StatusBadge domain="payment" status={payment.status} />,
    },
    { label: "Số tiền", value: <MoneyText value={payment.amount} /> },
    { label: "Phương thức", value: payment.method },
    {
      label: "Người trả",
      value: personText(payment.payer.fullName, payment.payer.phone),
    },
    {
      label: "Chủ trọ",
      value: personText(payment.landlord.fullName, payment.landlord.phone),
    },
    {
      label: "Phòng",
      value: payment.room
        ? `${payment.room.roomNumber}${payment.room.house ? ` · ${payment.room.house.name}` : ""}`
        : "—",
    },
    {
      label: "Mục thanh toán",
      value:
        payment.targetType === "deposit"
          ? `Tiền cọc${payment.deposit ? ` · ${payment.deposit.depositCode}` : ""}`
          : `Hóa đơn${payment.bill ? ` · ${payment.bill.billCode}` : ""}`,
    },
    {
      label: "Nội dung chuyển khoản",
      value: payment.transferContent,
      mono: true,
    },
    { label: "Ngày tạo", value: formatDateTime(payment.createdAt) },
    { label: "Ngày thanh toán", value: formatDateTime(payment.paidAt) },
    { label: "Ngày xác nhận", value: formatDateTime(payment.confirmedAt) },
    { label: "Lý do từ chối", value: payment.rejectReason },
  ];

  return (
    <div className="space-y-5">
      <KeyValueList items={items} />
      {payment.allocations.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">
            Phân bổ thanh toán
          </h3>
          <DataTable
            columns={[
              {
                key: "bill",
                header: "Hóa đơn",
                cell: (row) => (
                  <span className="font-mono text-xs">{row.billCode}</span>
                ),
              },
              {
                key: "amount",
                header: "Số tiền",
                align: "right",
                cell: (row) => <MoneyText value={row.amount} />,
              },
            ]}
            rows={payment.allocations}
            rowKey={(row) => row.id}
            ariaLabel="Phân bổ thanh toán"
          />
        </div>
      ) : null}
      {payment.proofImageUrl ? (
        <a
          href={payment.proofImageUrl}
          target="_blank"
          rel="noreferrer"
          className="text-sm font-medium text-primary hover:text-primary-hover"
        >
          Xem ảnh chứng từ
        </a>
      ) : null}
    </div>
  );
}

function ContractDetailView({ contract }: { contract: AdminContractDetail }) {
  const items: KeyValueItem[] = [
    { label: "Mã hợp đồng", value: contract.contractCode, mono: true },
    {
      label: "Trạng thái",
      value: <StatusBadge domain="contract" status={contract.status} />,
    },
    {
      label: "Người thuê",
      value: personText(contract.tenant.fullName, contract.tenant.phone),
    },
    {
      label: "Chủ trọ",
      value: personText(contract.landlord.fullName, contract.landlord.phone),
    },
    {
      label: "Phòng",
      value: `${contract.room.roomNumber}${contract.room.house ? ` · ${contract.room.house.name}` : ""}`,
    },
    { label: "Tiền thuê/tháng", value: <MoneyText value={contract.monthlyRent} /> },
    { label: "Tiền cọc", value: <MoneyText value={contract.depositAmount} /> },
    { label: "Chu kỳ thanh toán", value: `${contract.paymentCycle} tháng` },
    { label: "Ngày đến hạn", value: `Ngày ${contract.paymentDueDay}` },
    { label: "Báo trước", value: `${contract.noticeDays} ngày` },
    { label: "Ngày bắt đầu", value: formatDate(contract.startDate) },
    { label: "Ngày kết thúc", value: contract.endDate ? formatDate(contract.endDate) : "—" },
    { label: "Ngày ký", value: formatDateTime(contract.signedAt) },
    { label: "Ngày chấm dứt", value: formatDateTime(contract.terminatedAt) },
    { label: "Lý do chấm dứt", value: contract.terminationReason },
    { label: "Ghi chú", value: contract.note },
  ];

  return (
    <div className="space-y-5">
      <KeyValueList items={items} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-surface-raised p-4">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Người ở cùng
          </p>
          <p className="mt-1 text-sm text-foreground">
            {contract.occupants.length} người
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface-raised p-4">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Biên bản bàn giao
          </p>
          <p className="mt-1 text-sm text-foreground">
            {contract.handovers.length} biên bản
          </p>
        </div>
      </div>
    </div>
  );
}

function DepositDetailView({ deposit }: { deposit: AdminDepositDetail }) {
  const items: KeyValueItem[] = [
    { label: "Mã cọc", value: deposit.depositCode, mono: true },
    {
      label: "Trạng thái",
      value: <StatusBadge domain="deposit" status={deposit.status} />,
    },
    {
      label: "Người thuê",
      value: personText(deposit.tenant.fullName, deposit.tenant.phone),
    },
    {
      label: "Phòng",
      value: `${deposit.room.roomNumber} · ${deposit.room.house.name}`,
    },
    { label: "Số tiền cọc", value: <MoneyText value={deposit.amount} /> },
    { label: "Cho phép trả trực tiếp", value: deposit.allowDirectPayment ? "Có" : "Không" },
    { label: "Hết hạn giữ chỗ", value: formatDateTime(deposit.expiredAt) },
    { label: "Số tiền hoàn", value: <MoneyText value={deposit.refundAmount} /> },
    { label: "Số tiền giữ lại", value: <MoneyText value={deposit.forfeitedAmount} /> },
    { label: "Lý do hoàn", value: deposit.refundReason },
    { label: "Ngày hoàn", value: formatDateTime(deposit.refundedAt) },
    { label: "Ngày tạo", value: formatDateTime(deposit.createdAt) },
  ];

  return (
    <div className="space-y-5">
      <KeyValueList items={items} />
      {deposit.payments.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">
            Giao dịch thanh toán cọc
          </h3>
          <DataTable
            columns={[
              {
                key: "code",
                header: "Mã giao dịch",
                cell: (row) => (
                  <span className="font-mono text-xs">{row.paymentCode}</span>
                ),
              },
              {
                key: "amount",
                header: "Số tiền",
                align: "right",
                cell: (row) => <MoneyText value={row.amount} />,
              },
              {
                key: "status",
                header: "Trạng thái",
                cell: (row) => (
                  <StatusBadge domain="payment" status={row.status} />
                ),
              },
              {
                key: "created",
                header: "Thời điểm tạo",
                cell: (row) => formatDateTime(row.createdAt),
              },
            ]}
            rows={deposit.payments}
            rowKey={(row) => row.id}
            ariaLabel="Giao dịch thanh toán cọc"
          />
        </div>
      ) : null}
    </div>
  );
}

function SettlementDetailView({
  settlement,
}: {
  settlement: AdminSettlementDetail;
}) {
  const items: KeyValueItem[] = [
    { label: "Hợp đồng", value: settlement.contractCode, mono: true },
    {
      label: "Trạng thái",
      value: <StatusBadge domain="settlement" status={settlement.status} />,
    },
    {
      label: "Người thuê",
      value: personText(settlement.tenantName, settlement.tenantPhone),
    },
    {
      label: "Chủ trọ",
      value: personText(settlement.landlordName, settlement.landlordPhone),
    },
    {
      label: "Phòng",
      value: `${settlement.roomNumber} · ${addressText(settlement.houseName)}`,
    },
    { label: "Tiền cọc giữ", value: <MoneyText value={settlement.depositHeld} /> },
    {
      label: "Khấu trừ hư hỏng",
      value: <MoneyText value={settlement.damageDeduction} />,
    },
    {
      label: "Khấu trừ tiền thuê",
      value: <MoneyText value={settlement.unpaidDeduction} />,
    },
    {
      label: "Khấu trừ khác",
      value: <MoneyText value={settlement.otherDeduction} />,
    },
    { label: "Hoàn cho khách", value: <MoneyText value={settlement.refundAmount} /> },
    { label: "Khách còn nợ", value: <MoneyText value={settlement.amountDue} /> },
    {
      label: "Hạn thanh toán nợ",
      value: settlement.debtDueDate ? formatDate(settlement.debtDueDate) : "—",
    },
    { label: "Người lập", value: settlement.settlerName },
    { label: "Ngày quyết toán", value: formatDateTime(settlement.settledAt) },
    { label: "Ghi chú", value: settlement.note },
  ];

  return <KeyValueList items={items} />;
}

function MaintenanceDetailView({
  request,
}: {
  request: AdminMaintenanceDetail;
}) {
  const items: KeyValueItem[] = [
    { label: "Tiêu đề", value: request.title },
    {
      label: "Trạng thái",
      value: <StatusBadge domain="maintenance" status={request.status} />,
    },
    {
      label: "Độ ưu tiên",
      value: (
        <StatusBadge domain="maintenance_priority" status={request.priority} />
      ),
    },
    {
      label: "Người thuê",
      value: personText(request.tenantName, request.tenantPhone),
    },
    {
      label: "Phòng",
      value: `${request.roomNumber} · ${addressText(request.houseName)}`,
    },
    { label: "Người xử lý", value: request.assigneeName },
    {
      label: "Chi phí dự kiến",
      value: request.estimatedCost ? (
        <MoneyText value={request.estimatedCost} />
      ) : (
        "—"
      ),
    },
    {
      label: "Chi phí thực tế",
      value: request.actualCost ? (
        <MoneyText value={request.actualCost} />
      ) : (
        "—"
      ),
    },
    { label: "Bên chịu chi phí", value: request.costBearer },
    { label: "Lý do từ chối", value: request.rejectReason },
    { label: "Ngày tạo", value: formatDateTime(request.createdAt) },
    { label: "Ngày hoàn tất", value: formatDateTime(request.resolvedAt) },
  ];

  return (
    <div className="space-y-5">
      <KeyValueList items={items} />
      <div>
        <h3 className="text-sm font-semibold text-foreground">Mô tả</h3>
        <p className="mt-1 text-sm whitespace-pre-line text-muted-foreground">
          {request.description ?? "—"}
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        {request.images.length} ảnh · {request.comments.length} bình luận
      </p>
    </div>
  );
}

function BillDetailView({ detail }: { detail: AdminBillDetail }) {
  const { bill } = detail;
  const items: KeyValueItem[] = [
    { label: "Mã hóa đơn", value: bill.billCode, mono: true },
    {
      label: "Trạng thái",
      value: <StatusBadge domain="bill" status={bill.status} />,
    },
    { label: "Hợp đồng", value: bill.contractCode, mono: true },
    { label: "Người thuê", value: personText(bill.tenantFullName, bill.tenantPhone) },
    { label: "Phòng", value: `${bill.roomNumber} · ${addressText(bill.houseName)}` },
    { label: "Kỳ hóa đơn", value: formatMonthYear(bill.month, bill.year) },
    { label: "Ngày đến hạn", value: formatDate(bill.dueDate) },
    { label: "Tiền phòng", value: <MoneyText value={bill.roomAmount} /> },
    { label: "Tiền dịch vụ", value: <MoneyText value={bill.serviceAmount} /> },
    { label: "Phí khác", value: <MoneyText value={bill.otherAmount} /> },
    { label: "Giảm giá", value: <MoneyText value={bill.discountAmount} /> },
    { label: "Phí trễ hạn", value: <MoneyText value={bill.lateFee} /> },
    { label: "Tổng tiền", value: <MoneyText value={bill.totalAmount} /> },
    { label: "Đã thanh toán", value: <MoneyText value={bill.paidAmount} /> },
    { label: "Ngày phát hành", value: formatDateTime(bill.issuedAt) },
    { label: "Ngày thanh toán", value: formatDateTime(bill.paidAt) },
  ];

  const detailColumns: DataTableColumn<BillDetailRow>[] = [
    {
      key: "item",
      header: "Khoản mục",
      cell: (row) => row.description,
    },
    {
      key: "quantity",
      header: "SL",
      align: "right",
      cell: (row) => `${row.quantity} ${row.unit ?? ""}`.trim(),
    },
    {
      key: "unitPrice",
      header: "Đơn giá",
      align: "right",
      cell: (row) => <MoneyText value={row.unitPrice} />,
    },
    {
      key: "subtotal",
      header: "Thành tiền",
      align: "right",
      cell: (row) => <MoneyText value={row.subTotal} />,
    },
  ];

  const usageColumns: DataTableColumn<BillUsageRow>[] = [
    {
      key: "service",
      header: "Dịch vụ",
      cell: (row) => row.serviceName,
    },
    {
      key: "period",
      header: "Kỳ",
      cell: (row) => formatMonthYear(row.month, row.year),
    },
    {
      key: "usage",
      header: "Sử dụng",
      align: "right",
      cell: (row) => `${row.usageValue} ${row.unit}`,
    },
    {
      key: "reading",
      header: "Chỉ số cũ → mới",
      align: "right",
      cell: (row) => `${row.oldValue} → ${row.newValue}`,
    },
  ];

  return (
    <div className="space-y-5">
      <KeyValueList items={items} />
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">Chi tiết hóa đơn</h3>
        <DataTable
          columns={detailColumns}
          rows={detail.details}
          rowKey={(row) => row.id}
          ariaLabel="Chi tiết hóa đơn"
          empty={
            <EmptyState
              title="Không có khoản mục"
              description="Hóa đơn này chưa có chi tiết khoản mục."
            />
          }
        />
      </div>
      {detail.usage.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-foreground">
            Chỉ số sử dụng dịch vụ
          </h3>
          <DataTable
            columns={usageColumns}
            rows={detail.usage}
            rowKey={(row) => row.id}
            ariaLabel="Chỉ số sử dụng dịch vụ"
          />
        </div>
      ) : null}
    </div>
  );
}

function DetailContent({
  resource,
  detail,
}: {
  resource: AdminOperationsResource;
  detail: AdminDetail;
}) {
  switch (resource) {
    case "payments":
      return <PaymentDetail payment={detail as AdminPaymentDetail} />;
    case "contracts":
      return <ContractDetailView contract={detail as AdminContractDetail} />;
    case "deposits":
      return <DepositDetailView deposit={detail as AdminDepositDetail} />;
    case "settlements":
      return (
        <SettlementDetailView settlement={detail as AdminSettlementDetail} />
      );
    case "maintenance":
      return (
        <MaintenanceDetailView request={detail as AdminMaintenanceDetail} />
      );
    case "bills":
      return <BillDetailView detail={detail as AdminBillDetail} />;
  }
}

/* ------------------------------ Page ------------------------------ */

interface SelectedRow {
  id: number;
  title: string;
}

export function AdminOperationsPage({
  resource,
}: {
  resource: AdminOperationsResource;
}) {
  const config = RESOURCE_CONFIG[resource];
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<SelectedRow | null>(null);

  const query = useQuery({
    queryKey: ["admin-operations", resource, "list", page, status],
    queryFn: () =>
      listByResource(resource, {
        page,
        limit: PAGE_SIZE,
        ...(status ? { status } : {}),
      }),
  });

  const detailQuery = useQuery({
    queryKey: ["admin-operations", resource, "detail", selected?.id],
    queryFn: () => fetchDetail(resource, selected!.id),
    enabled: selected !== null,
  });

  const tabs: TabItem[] = [
    { value: "", label: "Tất cả" },
    ...config.statuses.map((value) => ({
      value,
      label: getStatusMeta(config.domain, value).label,
    })),
  ];

  const rows = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const handleSelect = (row: AdminRow) => {
    const title =
      "paymentCode" in row
        ? row.paymentCode
        : "depositCode" in row
          ? row.depositCode
          : "title" in row
            ? row.title
            : "billCode" in row
              ? row.billCode
              : row.contractCode;
    setSelected({ id: row.id, title });
  };

  const renderTable = () => {
    switch (resource) {
      case "payments":
        return (
          <PaymentsTable
            rows={rows as AdminPaymentListItem[]}
            loading={query.isPending}
            onSelect={handleSelect}
          />
        );
      case "contracts":
        return (
          <ContractsTable
            rows={rows as AdminContractListItem[]}
            loading={query.isPending}
            onSelect={handleSelect}
          />
        );
      case "deposits":
        return (
          <DepositsTable
            rows={rows as AdminDepositListItem[]}
            loading={query.isPending}
            onSelect={handleSelect}
          />
        );
      case "settlements":
        return (
          <SettlementsTable
            rows={rows as AdminSettlementListItem[]}
            loading={query.isPending}
            onSelect={handleSelect}
          />
        );
      case "maintenance":
        return (
          <MaintenanceTable
            rows={rows as AdminMaintenanceListItem[]}
            loading={query.isPending}
            onSelect={handleSelect}
          />
        );
      case "bills":
        return (
          <BillsTable
            rows={rows as AdminBillListItem[]}
            loading={query.isPending}
            onSelect={handleSelect}
          />
        );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={config.title} description={config.description} />

      <Tabs
        items={tabs}
        value={status}
        onValueChange={(next) => {
          setStatus(next);
          setPage(1);
        }}
        ariaLabel="Lọc theo trạng thái"
      />

      {query.isError ? (
        <ErrorState
          title={`Không tải được ${config.title.toLowerCase()}`}
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          {renderTable()}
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
        title={selected === null ? config.title : `${config.title} ${selected.title}`}
        size="2xl"
      >
        {detailQuery.isError ? (
          <ErrorState
            title="Không tải được chi tiết"
            error={detailQuery.error}
            onRetry={() => void detailQuery.refetch()}
          />
        ) : detailQuery.data === undefined ? (
          <p className="text-sm text-muted-foreground">Đang tải chi tiết...</p>
        ) : (
          <DetailContent resource={resource} detail={detailQuery.data} />
        )}
      </Modal>
    </div>
  );
}
