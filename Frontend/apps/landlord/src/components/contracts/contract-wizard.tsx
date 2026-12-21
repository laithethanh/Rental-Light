import type { CreateContractInput, House, Room } from "@repo/types";
import { useQuery } from "@tanstack/react-query";
import { Button, EmptyState, TextField, toast } from "@repo/ui";
import { Select } from "../ui/select";
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  CalendarClock,
  Check,
  FileSignature,
  House as HouseIcon,
  Info,
  KeyRound,
  Loader2,
  Phone,
  PiggyBank,
  UserRound,
  Wallet,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getErrorMessage } from "../../lib/errors";
import { formatVnd } from "../../lib/format";
import { multiplyMoney } from "../../lib/money";
import { contractApi, landlordDepositApi } from "../../lib/lease-api";
import { landlordPropertyApi } from "../../lib/landlord-property-api";
import { queryKeys } from "../../lib/query-keys";
import {
  ROOM_PROPERTY_TYPE_LABEL,
  ROOM_STATUS_META,
  toMoneyInput,
} from "../../lib/property";
import { useContractActions } from "../../hooks/use-contracts";
import {
  ContractTermsFields,
  emptyTerms,
  termsPayload,
  validateTerms,
  type ContractTermsErrors,
  type ContractTermsValues,
} from "./contract-form-fields";
import { cn } from "../../lib/cn";

const OPEN_STATUSES = new Set(["draft", "pending_signature", "active"]);

const STEPS = [
  { id: 1, label: "Phòng & khách thuê", icon: KeyRound },
  { id: 2, label: "Điều khoản", icon: FileSignature },
  { id: 3, label: "Xác nhận", icon: Check },
] as const;

const normalizePhone = (value: string): string =>
  value.replace(/[\s.-]/g, "");

const isValidPhone = (value: string): boolean =>
  /^(\+84|0)\d{9}$/.test(normalizePhone(value));

const stepOneErrors = (
  roomId: number | null,
  phone: string,
): { room?: string; phone?: string } => {
  const errors: { room?: string; phone?: string } = {};
  if (roomId === null) errors.room = "Chọn phòng cho hợp đồng.";
  if (phone.trim() === "") errors.phone = "Nhập số điện thoại khách thuê.";
  else if (!isValidPhone(phone)) {
    errors.phone = "Số điện thoại không hợp lệ (VD: 0901234567).";
  }
  return errors;
};

export interface ContractWizardProps {
  houseId: number;
  house: House | null;
  basePath: string;
  listPath: string;
  locked?: boolean;
}

export function ContractWizard({
  houseId,
  house,
  basePath,
  listPath,
  locked = false,
}: ContractWizardProps) {
  const navigate = useNavigate();
  const actions = useContractActions();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [roomId, setRoomId] = useState<number | null>(null);
  const [tenantPhone, setTenantPhone] = useState("");
  const [depositId, setDepositId] = useState<number | null>(null);
  const [terms, setTerms] = useState<ContractTermsValues>(() => emptyTerms());
  const [termsErrors, setTermsErrors] = useState<ContractTermsErrors>({});
  const [stepErrors, setStepErrors] = useState<{
    room?: string;
    phone?: string;
  }>({});
  const [acknowledged, setAcknowledged] = useState(false);

  const roomsQuery = useQuery({
    queryKey: [...queryKeys.houseRooms(houseId), "wizard"],
    queryFn: () =>
      landlordPropertyApi.listRooms(houseId, { page: 1, limit: 100 }),
    staleTime: 15_000,
  });

  const openContractsQuery = useQuery({
    queryKey: [...queryKeys.contractList({ houseId }), "open-set"],
    queryFn: () => contractApi.listMine({ houseId, page: 1, limit: 100 }),
    staleTime: 15_000,
  });

  const depositsQuery = useQuery({
    queryKey: [...queryKeys.houseDeposits(houseId), "held"],
    queryFn: () =>
      landlordDepositApi.list(houseId, { status: "held", limit: 100 }),
    staleTime: 15_000,
  });

  const rooms = roomsQuery.data?.data ?? [];
  const openRoomIds = useMemo(() => {
    const set = new Set<number>();
    for (const contract of openContractsQuery.data?.data ?? []) {
      if (OPEN_STATUSES.has(contract.status)) set.add(contract.room.id);
    }
    return set;
  }, [openContractsQuery.data]);

  const roomDeposits = useMemo(
    () =>
      (depositsQuery.data?.items ?? []).filter(
        (deposit) => deposit.room.id === roomId,
      ),
    [depositsQuery.data, roomId],
  );

  const selectedRoom = rooms.find((room) => room.id === roomId) ?? null;
  const selectedDeposit =
    roomDeposits.find((deposit) => deposit.id === depositId) ?? null;

  const selectRoom = (room: Room) => {
    setRoomId(room.id);
    setDepositId(null);
    setStepErrors((current) => ({ ...current, room: undefined }));
    setTerms((current) => ({
      ...current,
      monthlyRent: toMoneyInput(room.priceRoom),
      depositAmount: toMoneyInput(room.depositAmount),
    }));
  };

  const chooseDeposit = (value: string) => {
    const id = value === "" ? null : Number(value);
    setDepositId(id);
    const deposit = roomDeposits.find((item) => item.id === id);
    if (deposit === undefined) return;
    if (deposit.tenant.phone !== null && deposit.tenant.phone !== "") {
      setTenantPhone(deposit.tenant.phone);
      setStepErrors((current) => ({ ...current, phone: undefined }));
    }
    setTerms((current) => ({
      ...current,
      depositAmount: toMoneyInput(deposit.amount),
    }));
  };

  const goNext = () => {
    if (step === 1) {
      const errors = stepOneErrors(roomId, tenantPhone);
      setStepErrors(errors);
      if (Object.keys(errors).length > 0) return;
      setStep(2);
      return;
    }
    if (step === 2) {
      const errors = validateTerms(terms);
      setTermsErrors(errors);
      if (Object.keys(errors).length > 0) return;
      setStep(3);
    }
  };

  const submit = async () => {
    if (locked) {
      toast.error("Gói quản lý đã bị khóa. Gia hạn để tạo hợp đồng mới.");
      return;
    }
    if (roomId === null) {
      setStep(1);
      return;
    }
    const payload: CreateContractInput = {
      roomId,
      tenantPhone: normalizePhone(tenantPhone),
      depositId,
      ...termsPayload(terms),
    };
    try {
      const contract = await actions.create.mutateAsync({ houseId, input: payload });
      navigate(`${basePath}/contracts/${contract.id}`);
    } catch {
      // Hook already surfaces the error.
    }
  };

  return (
    <div className="space-y-6">
      <ol className="flex flex-wrap items-center gap-2 sm:gap-3">
        {STEPS.map((item, index) => {
          const state =
            step === item.id ? "current" : step > item.id ? "done" : "upcoming";
          return (
            <li key={item.id} className="flex items-center gap-2 sm:gap-3">
              <div
                className={cn(
                  "flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                  state === "current" &&
                    "border-primary bg-primary/10 text-primary",
                  state === "done" &&
                    "border-status-green-fg/20 bg-status-green-bg text-status-green-fg",
                  state === "upcoming" &&
                    "border-border bg-card text-muted-foreground",
                )}
                aria-current={state === "current" ? "step" : undefined}
              >
                <span className="grid size-5 place-items-center rounded-full bg-white/70 text-[11px] font-semibold">
                  {state === "done" ? (
                    <Check className="size-3" strokeWidth={2.6} aria-hidden />
                  ) : (
                    item.id
                  )}
                </span>
                {item.label}
              </div>
              {index < STEPS.length - 1 ? (
                <span className="h-px w-5 bg-border sm:w-8" aria-hidden />
              ) : null}
            </li>
          );
        })}
      </ol>

      {step === 1 ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
          <section className="space-y-3" aria-labelledby="wizard-room-heading">
            <div className="flex items-end justify-between gap-2">
              <div>
                <h2
                  id="wizard-room-heading"
                  className="text-sm font-semibold text-foreground"
                >
                  Chọn phòng
                </h2>
                <p className="text-xs text-muted-foreground">
                  {house === null ? "" : `${house.name} · `}
                  {rooms.length} phòng
                </p>
              </div>
              {roomsQuery.isFetching ? (
                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  Đang tải
                </span>
              ) : null}
            </div>

            {roomsQuery.isLoading ? (
              <RoomGridSkeleton />
            ) : roomsQuery.isError ? (
              <EmptyState
                icon={<Info className="size-5" strokeWidth={1.8} />}
                title="Không tải được danh sách phòng"
                description={getErrorMessage(
                  roomsQuery.error,
                  "Không thể tải danh sách phòng. Vui lòng thử lại.",
                  "Không thể tải danh sách phòng vì dữ liệu nhà vừa thay đổi ở nơi khác. Vui lòng tải lại trang.",
                )}
                action={
                  <Button variant="outline" size="sm" onClick={() => void roomsQuery.refetch()}>
                    Thử lại
                  </Button>
                }
              />
            ) : rooms.length === 0 ? (
              <EmptyState
                icon={<BedDouble className="size-5" strokeWidth={1.8} />}
                title="Nhà chưa có phòng"
                description="Thêm phòng cho nhà trước khi tạo hợp đồng."
                action={
                  <Link to={`/houses/${houseId}/rooms`}>
                    <Button size="sm" variant="outline">
                      Quản lý phòng
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Chọn phòng">
                {rooms.map((room) => {
                  const statusMeta = ROOM_STATUS_META[room.status];
                  const hasOpenContract = openRoomIds.has(room.id);
                  const disabled =
                    hasOpenContract ||
                    room.status === "full" ||
                    room.status === "maintenance";
                  const selected = room.id === roomId;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      disabled={disabled}
                      onClick={() => selectRoom(room)}
                      className={cn(
                        "group relative rounded-xl border p-3 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        selected
                          ? "border-primary bg-primary/[0.04] ring-1 ring-primary/30"
                          : "border-border bg-card hover:border-primary/40 hover:bg-muted/40",
                        disabled && "cursor-not-allowed opacity-55 hover:border-border hover:bg-card",
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              "grid size-9 place-items-center rounded-lg",
                              selected
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground",
                            )}
                            aria-hidden
                          >
                            <BedDouble className="size-4" strokeWidth={1.9} />
                          </span>
                          <div>
                            <p className="text-sm font-semibold text-foreground">
                              Phòng {room.roomNumber}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {ROOM_PROPERTY_TYPE_LABEL[room.propertyType]}
                              {room.floor === null ? "" : ` · Tầng ${room.floor}`}
                            </p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[11px] font-medium",
                            hasOpenContract
                              ? "bg-status-yellow-bg text-status-yellow-fg"
                              : statusMeta.variant === "green"
                                ? "bg-status-green-bg text-status-green-fg"
                                : statusMeta.variant === "red"
                                  ? "bg-status-red-bg text-status-red-fg"
                                  : "bg-status-gray-bg text-status-gray-fg",
                          )}
                        >
                          {hasOpenContract ? "Đang có HĐ" : statusMeta.label}
                        </span>
                      </div>
                      <div className="mt-2.5 flex items-center justify-between text-xs">
                        <span className="font-semibold text-finance-received">
                          {formatVnd(room.priceRoom)}
                          <span className="font-normal text-muted-foreground">
                            {" "}
                            / tháng
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-muted-foreground">
                          <UserRound className="size-3" strokeWidth={2} aria-hidden />
                          {room.currentPeople}/{room.maxPeople}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
            {stepErrors.room !== undefined ? (
              <p className="text-xs font-medium text-destructive" role="alert">
                {stepErrors.room}
              </p>
            ) : null}
          </section>

          <aside className="space-y-4">
            <div className="surface-panel space-y-4 p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                  <Phone className="size-4" strokeWidth={1.9} aria-hidden />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Khách thuê
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    Hệ thống tìm tài khoản theo SĐT
                  </p>
                </div>
              </div>
              <TextField
                label="Số điện thoại"
                inputMode="tel"
                autoComplete="off"
                placeholder="0901234567"
                value={tenantPhone}
                onChange={(event) => {
                  setTenantPhone(event.target.value);
                  setStepErrors((current) => ({ ...current, phone: undefined }));
                }}
                error={stepErrors.phone}
                required
                hint="Khách cần có tài khoản trên hệ thống."
              />
            </div>

            <div className="surface-panel space-y-3 p-4">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                  <PiggyBank className="size-4" strokeWidth={1.9} aria-hidden />
                </span>
                <div>
                  <h2 className="text-sm font-semibold text-foreground">
                    Cọc liên kết
                  </h2>
                  <p className="text-[11px] text-muted-foreground">
                    Tuỳ chọn, chuyển cọc sang hợp đồng
                  </p>
                </div>
              </div>
              {roomId === null ? (
                <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  Chọn phòng để xem cọc đang giữ.
                </p>
              ) : depositsQuery.isLoading ? (
                <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  Đang tải cọc...
                </p>
              ) : roomDeposits.length === 0 ? (
                <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                  Phòng này không có cọc nào đang giữ.
                </p>
              ) : (
                <Select
                  label="Chọn cọc"
                  value={depositId === null ? "" : String(depositId)}
                  onChange={(event) => chooseDeposit(event.target.value)}
                >
                  <option value="">Không liên kết cọc</option>
                  {roomDeposits.map((deposit) => (
                    <option key={deposit.id} value={String(deposit.id)}>
                      {deposit.depositCode} · {deposit.tenant.fullName ?? "Khách"} ·{" "}
                      {formatVnd(deposit.amount)}
                    </option>
                  ))}
                </Select>
              )}
              {selectedDeposit !== null ? (
                <p className="flex items-start gap-1.5 rounded-lg bg-status-green-bg/60 px-3 py-2 text-[11px] leading-relaxed text-status-green-fg">
                  <Check className="mt-0.5 size-3.5 shrink-0" strokeWidth={2.4} aria-hidden />
                  Sẽ dùng cọc {selectedDeposit.depositCode} và điền sẵn số điện thoại
                  khách thuê.
                </p>
              ) : null}
            </div>

            {selectedRoom !== null ? (
              <div className="rounded-xl border border-dashed border-border bg-card/60 p-4">
                <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                  Đang chọn
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground">
                  Phòng {selectedRoom.roomNumber}
                  {house === null ? "" : ` · ${house.name}`}
                </p>
                <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
                  <div className="flex justify-between gap-2">
                    <dt>Giá thuê</dt>
                    <dd className="font-medium text-foreground">
                      {formatVnd(selectedRoom.priceRoom)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Tiền cọc</dt>
                    <dd className="font-medium text-foreground">
                      {formatVnd(selectedRoom.depositAmount)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt>Sức chứa</dt>
                    <dd className="font-medium text-foreground">
                      {selectedRoom.maxPeople} người
                    </dd>
                  </div>
                </dl>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <section className="surface-panel p-4 sm:p-5">
            <div className="mb-4 flex items-center gap-2">
              <CalendarClock className="size-4 text-muted-foreground" strokeWidth={1.9} aria-hidden />
              <h2 className="text-sm font-semibold text-foreground">
                Điều khoản hợp đồng
              </h2>
            </div>
            <ContractTermsFields
              values={terms}
              errors={termsErrors}
              onChange={(key, value) =>
                setTerms((current) => ({ ...current, [key]: value }))
              }
            />
          </section>
          <aside className="space-y-3">
            <div className="rounded-xl border border-dashed border-border bg-card/60 p-4">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Phòng đã chọn
              </p>
              <p className="mt-1 text-sm font-semibold text-foreground">
                {selectedRoom === null ? "—" : `Phòng ${selectedRoom.roomNumber}`}
              </p>
              <p className="text-xs text-muted-foreground">
                {house === null ? "" : house.name}
              </p>
            </div>
            <div className="rounded-xl border border-dashed border-border bg-card/60 p-4">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Khách thuê
              </p>
              <p className="mt-1 text-sm font-semibold text-foreground">
                {tenantPhone || "—"}
              </p>
              <p className="text-xs text-muted-foreground">
                {selectedDeposit === null
                  ? "Không liên kết cọc"
                  : `Cọc ${selectedDeposit.depositCode}`}
              </p>
            </div>
            <div className="flex items-start gap-2 rounded-xl bg-muted/60 p-3 text-[11px] leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
              Người ở và biên bản bàn giao có thể thêm sau khi tạo hợp đồng.
            </div>
          </aside>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <section className="surface-panel p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Kiểm tra thông tin
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Hợp đồng sẽ được tạo ở trạng thái nháp. Bạn gửi khách thuê ký ở bước
              tiếp theo.
            </p>
            <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              <ReviewRow
                icon={<HouseIcon />}
                label="Nhà"
                value={house === null ? "—" : house.name}
              />
              <ReviewRow
                icon={<BedDouble />}
                label="Phòng"
                value={
                  selectedRoom === null
                    ? "—"
                    : `Phòng ${selectedRoom.roomNumber}`
                }
              />
              <ReviewRow
                icon={<Phone />}
                label="Khách thuê"
                value={tenantPhone || "—"}
              />
              <ReviewRow
                icon={<PiggyBank />}
                label="Cọc liên kết"
                value={
                  selectedDeposit === null
                    ? "Không liên kết"
                    : `${selectedDeposit.depositCode} · ${formatVnd(selectedDeposit.amount)}`
                }
              />
              <ReviewRow
                icon={<CalendarClock />}
                label="Thời hạn"
                value={`${terms.startDate} → ${terms.endDate === "" ? "Không thời hạn" : terms.endDate}`}
              />
              <ReviewRow
                icon={<KeyRound />}
                label="Ngày thu tiền"
                value={`Ngày ${terms.paymentDueDay} · mỗi ${terms.paymentCycle} tháng`}
              />
              <ReviewRow
                icon={<Wallet />}
                label="Giá thuê"
                value={formatVnd(terms.monthlyRent)}
              />
              <ReviewRow
                icon={<PiggyBank />}
                label="Tiền cọc"
                value={
                  terms.depositAmount.trim() === ""
                    ? "Theo giá phòng"
                    : formatVnd(terms.depositAmount)
                }
              />
            </dl>
            {terms.note.trim() !== "" ? (
              <div className="mt-4 rounded-lg bg-muted/60 px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
                <p className="mb-0.5 font-medium text-foreground">Ghi chú</p>
                {terms.note}
              </div>
            ) : null}
          </section>

          <aside className="space-y-4">
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Mỗi kỳ
              </p>
              <p className="money mt-1 text-2xl font-bold text-finance-received">
                {formatVnd(multiplyMoney(terms.monthlyRent, terms.paymentCycle))}
              </p>
              <p className="text-xs text-muted-foreground">
                vào ngày {terms.paymentDueDay || "—"} hằng tháng
              </p>
            </div>
            <label className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3.5 text-xs leading-relaxed text-muted-foreground">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(event) => setAcknowledged(event.target.checked)}
                className="mt-0.5 size-4 shrink-0 rounded border-border accent-primary"
              />
              <span>
                Tôi đã kiểm tra số điện thoại khách thuê, phòng và điều khoản. Sau
                khi tạo, hợp đồng ở trạng thái <strong className="text-foreground">nháp</strong>.
              </span>
            </label>
          </aside>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
        <div>
          {step > 1 ? (
            <Button
              variant="ghost"
              leftIcon={<ArrowLeft />}
              onClick={() => setStep((current) => (current === 3 ? 2 : 1))}
              disabled={actions.create.isPending}
            >
              Quay lại
            </Button>
          ) : (
            <Link to={listPath}>
              <Button variant="ghost">Huỷ</Button>
            </Link>
          )}
        </div>
        {step < 3 ? (
          <Button onClick={goNext} rightIcon={<ArrowRight />}>
            Tiếp tục
          </Button>
        ) : (
          <Button
            onClick={() => void submit()}
            loading={actions.create.isPending}
            disabled={!acknowledged || locked}
            leftIcon={<FileSignature />}
          >
            Tạo hợp đồng
          </Button>
        )}
      </div>
    </div>
  );
}

function ReviewRow({
  icon,
  label,
  value,
}: {
  icon: ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground [&_svg]:size-3.5" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          {label}
        </dt>
        <dd className="truncate text-sm font-medium text-foreground">{value}</dd>
      </div>
    </div>
  );
}

function RoomGridSkeleton() {
  return (
    <div className="grid gap-2.5 sm:grid-cols-2">
      {Array.from({ length: 4 }, (_, index) => (
        <div
          key={index}
          className="h-[92px] animate-pulse rounded-xl border border-border bg-muted/40"
        />
      ))}
    </div>
  );
}
