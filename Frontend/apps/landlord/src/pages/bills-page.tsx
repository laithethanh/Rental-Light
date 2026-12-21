import type { BillListItem, BillStatus } from "@repo/types";
import { Button, ConfirmDialog, EmptyState } from "@repo/ui";
import {
  CalendarDays,
  ReceiptText,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { AdhocBillDialog } from "../components/billing/adhoc-bill-dialog";
import { BillCard } from "../components/billing/bill-card";
import { BillEditDialog } from "../components/billing/bill-edit-dialog";
import { CancelBillDialog } from "../components/billing/cancel-bill-dialog";
import { GenerateBillsDialog } from "../components/billing/generate-bills-dialog";
import { PageHeader } from "../components/ui/page-header";
import { SelectMenu } from "../components/ui/select-menu";
import { ErrorBlock, PageSkeleton } from "../components/ui/states";
import { StatusTabs } from "../components/ui/status-tabs";
import { useBillActions, useHouseBills } from "../hooks/use-bills";
import { usePermissions } from "@repo/ui/vite";
import { BILL_STATUS_TABS } from "../lib/billing";
import { useHouseContext } from "../lib/house-context";
import { PERMISSION_CODES } from "@repo/types";

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => index + 1);

const buildYearOptions = (selectedYear: number | null): number[] => {
  const current = new Date().getFullYear();
  const values = new Set<number>();
  for (let year = current + 1; year >= current - 4; year -= 1) {
    values.add(year);
  }
  if (selectedYear !== null) values.add(selectedYear);
  return [...values].sort((a, b) => b - a);
};

export function BillsPage() {
  const params = useParams();
  const { houses, selectedHouseId, selectedHouse, selectHouse } =
    useHouseContext();
  const permissions = usePermissions();

  const routeHouseId = Number(params.houseId);
  const isHouseScoped = Number.isInteger(routeHouseId) && routeHouseId > 0;
  const houseId = isHouseScoped ? routeHouseId : selectedHouseId;

  if (!permissions.isLoading && !permissions.has(PERMISSION_CODES.BILL_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader
          title="Hóa đơn"
          breadcrumbs={[
            { label: "Nhà trọ", to: "/houses" },
            { label: "Hóa đơn" },
          ]}
        />
        <EmptyState
          icon={<ShieldAlert className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Không có quyền truy cập"
          description="Tài khoản của bạn không có quyền xem hóa đơn."
        />
      </div>
    );
  }

  if (houseId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Hóa đơn" />
        <EmptyState
          icon={<ReceiptText className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Chưa chọn nhà"
          description="Chọn một nhà trọ để xem và quản lý hóa đơn."
        />
      </div>
    );
  }

  return (
    <BillsContent
      houseId={houseId}
      houseName={
        selectedHouse !== null && selectedHouse.id === houseId
          ? selectedHouse.name
          : "Nhà trọ"
      }
      isHouseScoped={isHouseScoped}
      houses={houses}
      onSelectHouse={selectHouse}
    />
  );
}

interface BillsContentProps {
  houseId: number;
  houseName: string;
  isHouseScoped: boolean;
  houses: { id: number; name: string }[];
  onSelectHouse: (houseId: number) => void;
}

function BillsContent({
  houseId,
  houseName,
  isHouseScoped,
  houses,
  onSelectHouse,
}: BillsContentProps) {
  const now = new Date();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const permissions = usePermissions();
  const canManage = permissions.has(PERMISSION_CODES.BILL_MANAGE);

  const contractIdParam = Number(searchParams.get("contractId"));
  const contractId =
    Number.isInteger(contractIdParam) && contractIdParam > 0
      ? contractIdParam
      : null;
  const contractCode = searchParams.get("contractCode");

  const clearContractFilter = () => {
    const next = new URLSearchParams(searchParams);
    next.delete("contractId");
    next.delete("contractCode");
    setSearchParams(next, { replace: true });
  };

  const [status, setStatus] = useState<BillStatus | "all">("all");
  const [month, setMonth] = useState<number | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [adhocOpen, setAdhocOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<BillListItem | null>(null);
  const [cancelingBill, setCancelingBill] = useState<BillListItem | null>(null);
  const [issueTarget, setIssueTarget] = useState<BillListItem | null>(null);

  const filters = useMemo(
    () => ({
      ...(status === "all" ? {} : { status }),
      ...(contractId === null ? {} : { contractId }),
      ...(month === null ? {} : { month }),
      ...(year === null ? {} : { year }),
    }),
    [contractId, month, status, year],
  );

  const billsQuery = useHouseBills(houseId, filters);
  const { issueBill, issueSelected } = useBillActions(houseId);

  useEffect(() => {
    if (searchParams.get("action") !== "create") return;
    if (canManage) setGenerateOpen(true);
    const next = new URLSearchParams(searchParams);
    next.delete("action");
    setSearchParams(next, { replace: true });
  }, [canManage, searchParams, setSearchParams]);

  const bills = useMemo(
    () => (billsQuery.data?.pages ?? []).flatMap((page) => page.data),
    [billsQuery.data],
  );

  const totalCount =
    billsQuery.data?.pages[0]?.pagination?.total ?? bills.length;

  useEffect(() => {
    setSelectedIds([]);
  }, [filters, houseId]);

  const selectedDraftIds = useMemo(() => {
    const draftIds = new Set(
      bills.filter((bill) => bill.status === "draft").map((bill) => bill.id),
    );
    return selectedIds.filter((id) => draftIds.has(id));
  }, [bills, selectedIds]);

  const toggleSelected = (billId: number, selected: boolean) => {
    setSelectedIds((current) =>
      selected
        ? current.includes(billId)
          ? current
          : [...current, billId]
        : current.filter((id) => id !== billId),
    );
  };

  const detailHref = (billId: number) =>
    isHouseScoped ? `/houses/${houseId}/bills/${billId}` : `/bills/${billId}`;

  const hasFilters =
    status !== "all" || month !== null || year !== null || contractId !== null;

  const resetFilters = () => {
    setStatus("all");
    setMonth(null);
    setYear(null);
    if (contractId !== null) clearContractFilter();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={
          isHouseScoped
            ? [
                { label: "Nhà trọ", to: "/houses" },
                { label: houseName, to: `/houses/${houseId}` },
                { label: "Hóa đơn" },
              ]
            : [
                { label: "Nhà trọ", to: "/houses" },
                { label: "Hóa đơn" },
              ]
        }
        title="Hóa đơn"
        description={
          isHouseScoped
            ? `Hóa đơn của ${houseName}. Tạo nháp hàng tháng, theo dõi thanh toán và phát hành cho người thuê.`
            : `Chọn nhà để xem hóa đơn. Đang hiển thị hóa đơn của ${houseName}.`
        }
        actions={
          canManage ? (
            <>
              <Button
                variant="outline"
                leftIcon={
                  <ReceiptText className="size-4" strokeWidth={1.9} aria-hidden />
                }
                onClick={() => setAdhocOpen(true)}
              >
                Hóa đơn phát sinh
              </Button>
              <Button
                leftIcon={
                  <Sparkles className="size-4" strokeWidth={1.9} aria-hidden />
                }
                onClick={() => setGenerateOpen(true)}
              >
                Tạo hóa đơn tháng
              </Button>
            </>
          ) : undefined
        }
      />

      <StatusTabs
        tabs={BILL_STATUS_TABS.map((tab) => ({
          value: tab.value,
          label: tab.label,
        }))}
        value={status}
        onValueChange={(value) => setStatus(value as BillStatus | "all")}
        ariaLabel="Lọc hóa đơn theo trạng thái"
      />

      <div className="surface-panel flex flex-wrap items-center gap-2 p-3">
        {!isHouseScoped && houses.length > 1 ? (
          <SelectMenu
            ariaLabel="Chọn nhà"
            className="max-w-56 min-w-[8rem]"
            value={String(houseId)}
            onChange={(value) => onSelectHouse(Number(value))}
            options={houses.map((house) => ({
              value: String(house.id),
              label: house.name,
            }))}
          />
        ) : null}

        <SelectMenu
          ariaLabel="Lọc theo tháng"
          className="min-w-[8.5rem]"
          value={month === null ? "" : String(month)}
          onChange={(value) =>
            setMonth(value === "" ? null : Number(value))
          }
          options={[
            { value: "", label: "Tất cả tháng" },
            ...MONTH_OPTIONS.map((value) => ({
              value: String(value),
              label: `Tháng ${value}`,
            })),
          ]}
        />

        <SelectMenu
          ariaLabel="Lọc theo năm"
          className="min-w-[8.5rem]"
          value={year === null ? "" : String(year)}
          onChange={(value) => setYear(value === "" ? null : Number(value))}
          options={[
            { value: "", label: "Tất cả năm" },
            ...buildYearOptions(year).map((value) => ({
              value: String(value),
              label: `Năm ${value}`,
            })),
          ]}
        />

        {contractId !== null ? (
          <button
            type="button"
            onClick={clearContractFilter}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/5 px-3 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
          >
            Hợp đồng {contractCode ?? `#${contractId}`}
            <X className="size-3.5" strokeWidth={2} aria-hidden />
          </button>
        ) : null}

        {hasFilters ? (
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<RotateCcw className="size-3.5" strokeWidth={2} aria-hidden />}
            onClick={resetFilters}
          >
            Xóa lọc
          </Button>
        ) : null}

        <span className="ml-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarDays className="size-3.5" strokeWidth={1.9} aria-hidden />
          {totalCount} hóa đơn
        </span>
      </div>

      {billsQuery.isLoading ? (
        <PageSkeleton showMetrics={false} />
      ) : billsQuery.isError ? (
        <ErrorBlock
          error={billsQuery.error}
          title="Không tải được hóa đơn"
          onRetry={() => void billsQuery.refetch()}
          retrying={billsQuery.isFetching}
        />
      ) : bills.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="size-5" strokeWidth={1.8} aria-hidden />}
          title={
            hasFilters
              ? "Không có hóa đơn phù hợp"
              : "Chưa có hóa đơn nào"
          }
          description={
            hasFilters
              ? "Thử đổi bộ lọc trạng thái hoặc kỳ hóa đơn."
              : `Tạo hóa đơn nháp cho tháng ${now.getMonth() + 1}/${now.getFullYear()} từ chỉ số điện nước đã ghi.`
          }
          action={
            hasFilters ? (
              <Button variant="outline" onClick={resetFilters}>
                Xóa bộ lọc
              </Button>
            ) : canManage ? (
              <Button
                leftIcon={
                  <Sparkles className="size-4" strokeWidth={1.9} aria-hidden />
                }
                onClick={() => setGenerateOpen(true)}
              >
                Tạo hóa đơn tháng
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ul className="space-y-2">
            {bills.map((bill) => (
              <li key={bill.id}>
                <BillCard
                  bill={bill}
                  detailHref={detailHref(bill.id)}
                  showHouse={!isHouseScoped}
                  highlighted={contractId !== null && bill.contractId === contractId}
                  selected={selectedIds.includes(bill.id)}
                  onSelectChange={canManage ? toggleSelected : undefined}
                  onIssue={canManage ? setIssueTarget : undefined}
                  onEdit={canManage ? setEditingBill : undefined}
                  onCancel={canManage ? setCancelingBill : undefined}
                  onPrint={(target) =>
                    navigate(`${detailHref(target.id)}?print=1`)
                  }
                />
              </li>
            ))}
          </ul>

          {billsQuery.hasNextPage ? (
            <div className="flex justify-center pt-1">
              <Button
                variant="outline"
                loading={billsQuery.isFetchingNextPage}
                onClick={() => void billsQuery.fetchNextPage()}
              >
                Tải thêm hóa đơn
              </Button>
            </div>
          ) : null}
        </>
      )}

      {selectedDraftIds.length > 0 ? (
        <div className="sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/95 px-4 py-3 shadow-pop backdrop-blur">
          <p className="text-sm text-muted-foreground">
            Đã chọn {selectedDraftIds.length} hóa đơn nháp.
          </p>
          <Button
            onClick={() => setConfirmOpen(true)}
          >
            Phát hành đã chọn
          </Button>
        </div>
      ) : null}

      <GenerateBillsDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        houseId={houseId}
        defaultMonth={now.getMonth() + 1}
        defaultYear={now.getFullYear()}
        onCreated={() => setStatus("draft")}
      />

      <AdhocBillDialog
        open={adhocOpen}
        onOpenChange={setAdhocOpen}
        houseId={houseId}
        defaultMonth={now.getMonth() + 1}
        defaultYear={now.getFullYear()}
      />

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={`Phát hành ${selectedDraftIds.length} hóa đơn nháp?`}
        description="Sau khi phát hành, hóa đơn chuyển sang trạng thái chưa thanh toán và được gửi tới người thuê."
        confirmLabel="Phát hành"
        loading={issueSelected.isPending}
        onConfirm={async () => {
          try {
            await issueSelected.mutateAsync(selectedDraftIds);
            setSelectedIds([]);
          } catch {
            // Mutation hook already surfaces the error toast.
          }
        }}
      />

      <ConfirmDialog
        open={issueTarget !== null}
        onOpenChange={(open) => {
          if (!open) setIssueTarget(null);
        }}
        title={`Phát hành hóa đơn ${issueTarget?.billCode ?? ""}?`}
        description="Sau khi phát hành, hóa đơn chuyển sang trạng thái chưa thanh toán và được gửi tới người thuê."
        confirmLabel="Phát hành"
        loading={issueBill.isPending}
        onConfirm={async () => {
          if (issueTarget === null) return;
          try {
            await issueBill.mutateAsync(issueTarget.id);
            setIssueTarget(null);
          } catch {
            // Mutation hook already surfaces the error toast.
          }
        }}
      />

      {editingBill !== null ? (
        <BillEditDialog
          open
          onOpenChange={(open) => {
            if (!open) setEditingBill(null);
          }}
          bill={editingBill}
          houseId={houseId}
        />
      ) : null}

      {cancelingBill !== null ? (
        <CancelBillDialog
          open
          onOpenChange={(open) => {
            if (!open) setCancelingBill(null);
          }}
          bill={cancelingBill}
          houseId={houseId}
        />
      ) : null}
    </div>
  );
}
