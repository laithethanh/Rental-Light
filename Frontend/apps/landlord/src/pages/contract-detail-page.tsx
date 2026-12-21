import type { ContractDetail, HandoverType } from "@repo/types";
import { Button, EmptyState, StatusBadge, Tabs } from "@repo/ui";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CalendarPlus,
  Coins,
  DoorOpen,
  FileSignature,
  Home,
  KeyRound,
  MapPin,
  Phone,
  Plus,
  ReceiptText,
  RefreshCw,
  Scale,
  SearchX,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  ContractActions,
  type ContractDialogAction,
} from "../components/contracts/contract-actions";
import { ContractPdfCard } from "../components/contracts/contract-pdf-card";
import { MoveOutRequestList } from "../components/move-outs/move-out-request-list";
import { SettlementWorkspace } from "../components/settlements/settlement-workspace";
import { ContractStatusStepper } from "../components/contracts/contract-status-stepper";
import { HandoverCard } from "../components/contracts/handover-card";
import { HandoverFormSheet } from "../components/contracts/handover-form-sheet";
import { OccupantCard } from "../components/contracts/occupant-card";
import { OccupantFormModal } from "../components/contracts/occupant-form-modal";
import {
  RentChangeDialog,
  RentChangeTimeline,
} from "../components/contracts/rent-change-panel";
import { InfoItem } from "../components/ui/info-item";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, LoadingBlock, PageSkeleton } from "../components/ui/states";
import { useContractDetail } from "../hooks/use-contracts";
import { usePermissions } from "@repo/ui/vite";
import {
  displayOrDash,
  formatContractEndDate,
  formatDateValue,
  formatDateTimeValue,
  formatVnd,
  remainingDaysLabel,
} from "../lib/format";
import { multiplyMoney } from "../lib/money";
import { PERMISSION_CODES } from "@repo/types";
import { cn } from "../lib/cn";

const TERMINAL = new Set(["finished", "terminated", "liquidated"]);

const TABS = [
  { value: "overview", label: "Tổng quan", icon: <Home /> },
  { value: "occupants", label: "Người ở", icon: <Users /> },
  { value: "handovers", label: "Bàn giao", icon: <KeyRound /> },
  { value: "rent", label: "Điều chỉnh giá", icon: <Coins /> },
  { value: "finance", label: "Tài chính", icon: <ReceiptText /> },
  { value: "move-out", label: "Trả phòng HĐ", icon: <DoorOpen /> },
  { value: "settlement", label: "Quyết toán HĐ", icon: <Scale /> },
] as const;

type TabValue = (typeof TABS)[number]["value"];

const resolveTab = (raw: string | null): TabValue =>
  TABS.some((tab) => tab.value === raw) ? (raw as TabValue) : "overview";

const CONTRACT_ACTIONS = [
  "rent-change",
  "add-occupant",
  "handover",
  "handover-move-in",
  "handover-move-out",
  "activate",
  "cancel",
  "extend",
  "finish",
  "terminate",
  "liquidate",
  "upload-signed",
  "send-for-signature",
] as const;

type ContractRouteAction = (typeof CONTRACT_ACTIONS)[number];

const resolveAction = (raw: string | null): ContractRouteAction | null =>
  raw !== null && (CONTRACT_ACTIONS as readonly string[]).includes(raw)
    ? (raw as ContractRouteAction)
    : null;

const CONTRACT_DIALOG_ACTIONS: ReadonlySet<string> = new Set<ContractDialogAction>([
  "activate",
  "cancel",
  "extend",
  "finish",
  "terminate",
  "liquidate",
  "upload-signed",
  "send-for-signature",
]);

const resolveEffectiveRent = (contract: ContractDetail): string => {
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate(),
  ).padStart(2, "0")}`;
  const applied = contract.rentChanges
    .filter((change) => change.effectiveFrom <= today)
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  return applied.length === 0
    ? contract.monthlyRent
    : applied[applied.length - 1].newRent;
};

export function ContractDetailPage() {
  const params = useParams();
  const permissions = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const contractIdRaw = Number(params.contractId);
  const contractId =
    Number.isInteger(contractIdRaw) && contractIdRaw > 0 ? contractIdRaw : null;
  const routeHouseIdRaw = Number(params.houseId);
  const routeHouseId =
    Number.isInteger(routeHouseIdRaw) && routeHouseIdRaw > 0
      ? routeHouseIdRaw
      : null;

  const detailQuery = useContractDetail(contractId);
  const contract = detailQuery.data ?? null;

  const requestedTab = resolveTab(searchParams.get("tab"));
  const terminalStatus =
    contract !== null && TERMINAL.has(contract.status);
  const tab: TabValue =
    requestedTab === "rent" && terminalStatus ? "overview" : requestedTab;
  const action = resolveAction(searchParams.get("action"));
  const handoverType: HandoverType | null =
    action === "handover" || action === "handover-move-out"
      ? "move_out"
      : action === "handover-move-in"
        ? "move_in"
        : null;
  const rentOpen = action === "rent-change";
  const occupantModalOpen = action === "add-occupant";
  const contractAction: ContractDialogAction | null =
    action !== null && CONTRACT_DIALOG_ACTIONS.has(action)
      ? (action as ContractDialogAction)
      : null;

  const houseId = routeHouseId ?? contract?.room.house.id ?? null;
  const basePath = routeHouseId === null ? "" : `/houses/${routeHouseId}`;

  const activeOccupants = useMemo(
    () =>
      (contract?.occupants ?? []).filter(
        (occupant) => occupant.moveOutDate === null,
      ),
    [contract],
  );

  const setTab = (next: string) => {
    const updated = new URLSearchParams(searchParams);
    if (next === "overview") updated.delete("tab");
    else updated.set("tab", next);
    setSearchParams(updated);
  };

  const setAction = (next: ContractRouteAction | null) => {
    const updated = new URLSearchParams(searchParams);
    if (next === null) updated.delete("action");
    else updated.set("action", next);
    setSearchParams(updated, { replace: next === null });
  };

  if (permissions.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  if (!permissions.has(PERMISSION_CODES.CONTRACT_VIEW)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Chi tiết hợp đồng" />
        <EmptyState
          icon={<SearchX className="size-5" strokeWidth={1.8} />}
          title="Bạn không có quyền xem hợp đồng"
          description="Liên hệ chủ tài khoản để được cấp quyền quản lý hợp đồng."
        />
      </div>
    );
  }

  if (contractId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Chi tiết hợp đồng" />
        <EmptyState
          icon={<FileSignature className="size-5" strokeWidth={1.8} />}
          title="Hợp đồng không tồn tại"
          description="Đường dẫn không hợp lệ. Quay lại danh sách hợp đồng."
          action={
            <Link to="/contracts">
              <Button variant="outline">Danh sách hợp đồng</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Chi tiết hợp đồng" />
        <LoadingBlock label="Đang tải hợp đồng..." rows={6} />
      </div>
    );
  }

  if (detailQuery.isError || contract === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Chi tiết hợp đồng" />
        <ErrorBlock
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
          retrying={detailQuery.isFetching}
          title="Không thể tải hợp đồng"
        />
      </div>
    );
  }

  const canManage = permissions.has(PERMISSION_CODES.CONTRACT_MANAGE);
  const isTerminal = TERMINAL.has(contract.status);
  const writeLocked = isTerminal;
  const remaining = remainingDaysLabel(contract.endDate);
  const depositHandovers = contract.handovers.filter(
    (handover) => handover.type === "move_in",
  );
  const moveOutHandovers = contract.handovers.filter(
    (handover) => handover.type === "move_out",
  );
  const hasMoveIn = depositHandovers.length > 0;
  const hasMoveOut = moveOutHandovers.length > 0;
  const canManageHandovers = canManage && !isTerminal;
  const canCreateMoveIn = canManageHandovers && !isTerminal && !hasMoveIn;
  const canCreateMoveOut =
    canManageHandovers &&
    !hasMoveOut &&
    (contract.status === "active" ||
      contract.status === "finished" ||
      contract.status === "terminated");

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: "Nhà trọ", to: "/houses" },
          {
            label: contract.room.house.name,
            to: `/houses/${contract.room.house.id}`,
          },
          {
            label: "Hợp đồng",
            to: `/houses/${contract.room.house.id}/contracts`,
          },
          { label: contract.contractCode },
        ]}
        title={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-lg tracking-wide sm:text-xl">
              {contract.contractCode}
            </span>
            <StatusBadge domain="contract" status={contract.status} />
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="size-3.5" strokeWidth={1.9} aria-hidden />
              {displayOrDash(contract.tenant.fullName)}
              {contract.tenant.phone === null
                ? ""
                : ` · ${contract.tenant.phone}`}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Home className="size-3.5" strokeWidth={1.9} aria-hidden />
              Phòng {contract.room.roomNumber} · {contract.room.house.name}
            </span>
          </span>
        }
        actions={
          <>
            <Link to={`${basePath}/contracts`}>
              <Button variant="ghost" leftIcon={<ArrowLeft />}>
                Danh sách
              </Button>
            </Link>
            {houseId === null ? null : (
              <ContractActions
                contract={contract}
                houseId={houseId}
                canManage={canManage}
                action={contractAction}
                onActionChange={setAction}
              />
            )}
          </>
        }
      />

      {contract.status === "terminated" ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-destructive/25 bg-destructive/[0.04] px-4 py-3 text-sm">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-destructive"
            strokeWidth={2}
            aria-hidden
          />
          <div>
            <p className="font-medium text-destructive">
              Hợp đồng đã chấm dứt
              {contract.terminatedAt === null
                ? ""
                : ` từ ${formatDateValue(contract.terminatedAt)}`}
            </p>
            {contract.terminationReason !== null ? (
              <p className="mt-0.5 text-xs text-muted-foreground">
                Lý do: {contract.terminationReason}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {contract.status === "finished" || contract.status === "liquidated" ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            strokeWidth={2}
            aria-hidden
          />
          <div>
            <p className="font-medium text-foreground">
              {contract.status === "liquidated"
                ? "Hợp đồng đã thanh lý"
                : "Hợp đồng đã kết thúc"}
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Hồ sơ chỉ xem. Các thay đổi về phòng, cọc và hoá đơn được quản lý ở
              giai đoạn quyết toán.
            </p>
          </div>
        </div>
      ) : null}

      <ContractStatusStepper status={contract.status} />

      <Tabs
        items={TABS.map((item) => ({
          value: item.value,
          label: item.label,
          icon: item.icon,
          count:
            item.value === "occupants"
              ? activeOccupants.length
              : item.value === "handovers"
                ? contract.handovers.length
                : undefined,
        }))}
        value={tab}
        onValueChange={setTab}
        ariaLabel="Chi tiết hợp đồng"
        className="surface-panel px-3 pt-1 sm:px-4"
      />

      {tab === "overview" ? (
        <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <section className="surface-panel p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-foreground">
                Thông tin thuê
              </h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <InfoItem
                  icon={<CalendarClock />}
                  label="Thời hạn"
                  value={`${formatDateValue(contract.startDate)} – ${formatContractEndDate(contract.endDate)}`}
                />
                <InfoItem
                  icon={<Wallet />}
                  label="Giá thuê"
                  value={
                    <span className="money text-finance-received">
                      {formatVnd(resolveEffectiveRent(contract))}
                      <span className="ml-1 text-xs font-normal text-muted-foreground">
                        / tháng
                      </span>
                    </span>
                  }
                />
                <InfoItem
                  icon={<Coins />}
                  label="Tiền cọc"
                  value={
                    <span className="money text-finance-deposit">
                      {formatVnd(contract.depositAmount)}
                    </span>
                  }
                />
                <InfoItem
                  icon={<ReceiptText />}
                  label="Kỳ thanh toán"
                  value={`${contract.paymentCycle} tháng · ngày ${contract.paymentDueDay}`}
                />
                <InfoItem
                  icon={<CalendarPlus />}
                  label="Báo trước khi hết hạn"
                  value={`${contract.noticeDays} ngày`}
                />
                <InfoItem
                  icon={<Users />}
                  label="Người ở hiện tại"
                  value={`${activeOccupants.length} người`}
                />
              </div>
              {remaining !== null && contract.status === "active" ? (
                <p className="mt-3 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  {remaining}
                </p>
              ) : null}
            </section>

            <section className="surface-panel p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-foreground">
                Các bên liên quan
              </h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <InfoItem
                  icon={<UserRound />}
                  label="Khách thuê"
                  value={displayOrDash(contract.tenant.fullName)}
                />
                <InfoItem
                  icon={<Phone />}
                  label="SĐT khách thuê"
                  value={displayOrDash(contract.tenant.phone)}
                />
                <InfoItem
                  icon={<UserRound />}
                  label="Chủ trọ"
                  value={displayOrDash(contract.landlord.fullName)}
                />
                <InfoItem
                  icon={<Phone />}
                  label="SĐT chủ trọ"
                  value={displayOrDash(contract.landlord.phone)}
                />
              </div>
              <div className="mt-2.5 flex items-start gap-2.5 rounded-xl border border-border bg-muted/20 px-3 py-2.5">
                <MapPin
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                  strokeWidth={1.9}
                  aria-hidden
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    Địa chỉ
                  </p>
                  <p className="mt-0.5 text-sm text-foreground">
                    {contract.room.house.address}
                  </p>
                </div>
              </div>
            </section>

            {contract.note !== null && contract.note.trim() !== "" ? (
              <section className="surface-panel p-4 sm:p-5">
                <h2 className="text-sm font-semibold text-foreground">
                  Ghi chú hợp đồng
                </h2>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-muted-foreground">
                  {contract.note}
                </p>
              </section>
            ) : null}
          </div>

          <aside className="space-y-4">
            <ContractPdfCard
              mediaId={contract.contractPdfMediaId}
              signedAt={contract.signedAt}
            />
            <section className="surface-panel space-y-2 p-4 text-xs text-muted-foreground">
              <h2 className="text-sm font-semibold text-foreground">
                Mốc thời gian
              </h2>
              <Row label="Tạo hợp đồng" value={formatDateTimeValue(contract.createdAt)} />
              <Row
                label="Cập nhật gần nhất"
                value={formatDateTimeValue(contract.updatedAt)}
              />
              <Row
                label="Khách ký"
                value={
                  contract.signedAt === null
                    ? "Chưa ký"
                    : formatDateTimeValue(contract.signedAt)
                }
              />
              {contract.renewedFromContractId !== null ? (
                <Row
                  label="Gia hạn từ"
                  value={
                    <Link
                      to={`/contracts/${contract.renewedFromContractId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      HĐ #{contract.renewedFromContractId}
                    </Link>
                  }
                />
              ) : null}
            </section>
          </aside>
        </div>
      ) : null}

      {tab === "occupants" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {activeOccupants.length} người đang ở · {contract.occupants.length}{" "}
              người trong hồ sơ
            </p>
            {canManage && !writeLocked && houseId !== null ? (
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Plus />}
                onClick={() => setAction("add-occupant")}
              >
                Thêm người ở
              </Button>
            ) : null}
          </div>

          {contract.occupants.length === 0 ? (
            <EmptyState
              icon={<Users className="size-5" strokeWidth={1.8} />}
              title="Chưa có người ở"
              description="Thêm người ở để lưu thông tin CCCD và đăng ký tạm trú."
              action={
                canManage && !writeLocked && houseId !== null ? (
                  <Button
                    size="sm"
                    leftIcon={<Plus />}
                    onClick={() => setAction("add-occupant")}
                  >
                    Thêm người ở
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="space-y-2.5">
              {contract.occupants.map((occupant) => (
                <li key={occupant.id}>
                  <OccupantCard
                    occupant={occupant}
                    contractId={contract.id}
                    houseId={houseId ?? 0}
                    contractStartDate={contract.startDate}
                    canManage={canManage && !writeLocked}
                    otherActiveOccupants={activeOccupants.filter(
                      (item) => item.id !== occupant.id,
                    )}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {tab === "handovers" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Biên bản ghi nhận hiện trạng tài sản khi nhận và trả phòng.
            </p>
            {canCreateMoveIn || canCreateMoveOut ? (
              <div className="flex flex-wrap gap-2">
                {canCreateMoveIn ? (
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<KeyRound />}
                    onClick={() => setAction("handover-move-in")}
                  >
                    Bàn giao nhận phòng
                  </Button>
                ) : null}
                {canCreateMoveOut ? (
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<KeyRound />}
                    onClick={() => setAction("handover-move-out")}
                  >
                    Bàn giao trả phòng
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>

          {contract.handovers.length === 0 ? (
            <EmptyState
              icon={<KeyRound className="size-5" strokeWidth={1.8} />}
              title="Chưa có biên bản bàn giao"
              description="Tạo biên bản nhận phòng để ghi lại tài sản và hiện trạng ban đầu."
              action={
                canCreateMoveIn ? (
                  <Button
                    size="sm"
                    leftIcon={<KeyRound />}
                    onClick={() => setAction("handover-move-in")}
                  >
                    Tạo biên bản nhận phòng
                  </Button>
                ) : canCreateMoveOut ? (
                  <Button
                    size="sm"
                    leftIcon={<KeyRound />}
                    onClick={() => setAction("handover-move-out")}
                  >
                    Tạo biên bản trả phòng
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-2.5">
              {contract.handovers.map((handover) => (
                <HandoverCard
                  key={handover.id}
                  handover={handover}
                  contractId={contract.id}
                  houseId={houseId ?? 0}
                  canManage={canManage}
                />
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === "rent" ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Lịch sử điều chỉnh giá thuê áp dụng cho hợp đồng này.
            </p>
            {canManage && contract.status === "active" ? (
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Plus />}
                onClick={() => setAction("rent-change")}
              >
                Thêm điều chỉnh
              </Button>
            ) : null}
          </div>
          <RentChangeTimeline
            changes={contract.rentChanges}
            currentRent={contract.monthlyRent}
          />
          {contract.status !== "active" ? (
            <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
              Chỉ hợp đồng đang hiệu lực mới có thể điều chỉnh giá thuê.
            </p>
          ) : null}
        </div>
      ) : null}

      {tab === "finance" ? (
        <FinanceTab contract={contract} basePath={basePath} />
      ) : null}

      {tab === "move-out" ? (
        <MoveOutRequestList
          contractId={contract.id}
          houseId={houseId ?? contract.room.house.id}
          canHandle={permissions.has(PERMISSION_CODES.MOVE_OUT_HANDLE)}
          handoversHref={`${basePath}/contracts/${contract.id}?tab=handovers&action=handover`}
          settlementHref={`${basePath}/contracts/${contract.id}/settlement`}
        />
      ) : null}

      {tab === "settlement" ? (
        <SettlementWorkspace
          contractId={contract.id}
          houseId={houseId ?? contract.room.house.id}
        />
      ) : null}

      {houseId !== null ? (
        <>
          <OccupantFormModal
            contractId={contract.id}
            houseId={houseId}
            occupant={null}
            defaultMoveInDate={contract.startDate.slice(0, 10)}
            open={occupantModalOpen}
            onOpenChange={(open) => {
              if (!open) setAction(null);
            }}
          />
          {handoverType !== null ? (
            <HandoverFormSheet
              contractId={contract.id}
              houseId={houseId}
              roomId={contract.room.id}
              defaultType={handoverType}
              open={handoverType !== null}
              onOpenChange={(open) => {
                if (!open) setAction(null);
              }}
            />
          ) : null}
          <RentChangeDialog
            contract={contract}
            houseId={houseId}
            open={rentOpen}
            onOpenChange={(open) => {
              if (!open) setAction(null);
            }}
          />
        </>
      ) : null}

      <div className="flex justify-center pt-1">
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<RefreshCw />}
          loading={detailQuery.isFetching}
          onClick={() => void detailQuery.refetch()}
        >
          Làm mới dữ liệu
        </Button>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <span className="text-right font-medium text-foreground">{value}</span>
    </div>
  );
}

function FinanceTab({
  contract,
  basePath,
}: {
  contract: ContractDetail;
  basePath: string;
}) {
  const effectiveRent = resolveEffectiveRent(contract);
  const cycleTotal = multiplyMoney(effectiveRent, contract.paymentCycle);
  const items = [
    {
      label: "Giá thuê mỗi tháng",
      value: effectiveRent,
      tone: "received",
    },
    {
      label: `Mỗi kỳ thanh toán (${contract.paymentCycle} tháng)`,
      value: cycleTotal,
      tone: "received",
    },
    { label: "Tiền cọc", value: contract.depositAmount, tone: "deposit" },
  ] as const;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <section className="surface-panel p-4 sm:p-5">
        <h2 className="text-sm font-semibold text-foreground">
          Điều khoản tài chính
        </h2>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
          {items.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-border bg-muted/20 px-3 py-2.5"
            >
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                {item.label}
              </p>
              <p
                className={cn(
                  "money mt-0.5 text-lg font-bold",
                  item.tone === "received"
                    ? "text-finance-received"
                    : "text-finance-deposit",
                )}
              >
                {formatVnd(item.value)}
              </p>
            </div>
          ))}
        </div>
        <div className="mt-3 space-y-2 rounded-xl bg-muted/50 px-3.5 py-3 text-xs text-muted-foreground">
          <p>
            Ngày thu tiền hằng tháng:{" "}
            <strong className="text-foreground">ngày {contract.paymentDueDay}</strong>
          </p>
          <p>
            Báo trước khi hết hạn:{" "}
            <strong className="text-foreground">{contract.noticeDays} ngày</strong>
          </p>
          <p>
            Thời hạn:{" "}
            <strong className="text-foreground">
              {formatDateValue(contract.startDate)} – {formatContractEndDate(contract.endDate)}
            </strong>
          </p>
        </div>
      </section>

      <aside className="surface-panel space-y-3 p-4">
        <div className="flex items-center gap-2">
          <span className="grid size-9 place-items-center rounded-xl bg-secondary text-secondary-foreground">
            <ReceiptText className="size-4" strokeWidth={1.9} aria-hidden />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-foreground">Hoá đơn</h3>
            <p className="text-[11px] text-muted-foreground">
              Quản lý hoá đơn của phòng
            </p>
          </div>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Hoá đơn hằng tháng được lập theo phòng{" "}
          <strong className="text-foreground">
            {contract.room.roomNumber}
          </strong>
          . Mở trang hoá đơn của nhà để xem chi tiết từng kỳ.
        </p>
        <div className="grid gap-2">
          <Link to={`${basePath}/bills`} className="block">
            <Button variant="outline" fullWidth leftIcon={<ReceiptText />}>
              Xem hoá đơn của nhà
            </Button>
          </Link>
          <Link to={`${basePath}/deposits`} className="block">
            <Button variant="outline" fullWidth leftIcon={<Wallet />}>
              Quản lý tiền cọc
            </Button>
          </Link>
          <Link to={`${basePath}/receivables`} className="block">
            <Button variant="outline" fullWidth leftIcon={<Coins />}>
              Công nợ & thanh toán
            </Button>
          </Link>
        </div>
      </aside>
    </div>
  );
}
