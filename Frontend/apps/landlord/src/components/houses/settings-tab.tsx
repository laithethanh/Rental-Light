import type {
  CreateHouseInput,
  UpdateHouseInput,
  UpdateHousePaymentSettingsInput,
} from "@repo/api-client";
import { propertyTypeLabel } from "@repo/formatters";
import type { House, LandlordSubscription } from "@repo/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "@repo/ui/vite";
import {
  Button,
  ConfirmDialog,
  StatusBadge,
  toast,
} from "@repo/ui";
import {
  AlertTriangle,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  Landmark,
  Pencil,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SelectMenu } from "../ui/select-menu";
import { landlordAccountApi } from "../../lib/account-api";
import { getErrorMessage, refreshOnConflict } from "../../lib/errors";
import { formatHouseLocation } from "../../lib/format";
import { landlordPropertyApi } from "../../lib/landlord-property-api";
import { queryKeys } from "../../lib/query-keys";
import { HouseFormModal } from "./house-form-modal";

export interface SettingsTabProps {
  house: House;
  subscription: LandlordSubscription | undefined;
  canManage: boolean;
  locked: boolean;
}

export function SettingsTab({
  house,
  subscription,
  canManage,
  locked,
}: SettingsTabProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const session = useSession();
  const userId = session.user?.id ?? null;

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const [allowDirectPayment, setAllowDirectPayment] = useState(
    house.allowDirectPayment,
  );
  const [defaultBankAccountId, setDefaultBankAccountId] = useState<string>(
    house.defaultBankAccountId === null ? "" : String(house.defaultBankAccountId),
  );

  useEffect(() => {
    setAllowDirectPayment(house.allowDirectPayment);
    setDefaultBankAccountId(
      house.defaultBankAccountId === null
        ? ""
        : String(house.defaultBankAccountId),
    );
  }, [house.allowDirectPayment, house.defaultBankAccountId]);

  const accountsQuery = useQuery({
    queryKey: queryKeys.bankAccounts(userId),
    queryFn: () => landlordAccountApi.listBankAccounts(),
    enabled: canManage && session.status === "authenticated",
    staleTime: 60_000,
  });

  const activeAccounts = (accountsQuery.data?.accounts ?? []).filter(
    (account) => account.isActive,
  );

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.house(house.id) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.houses() });
  };

  const updateMutation = useMutation({
    mutationFn: async (input: CreateHouseInput | UpdateHouseInput) =>
      landlordPropertyApi.updateHouse(house.id, input as UpdateHouseInput),
    onSuccess: async () => {
      toast.success("Đã lưu thông tin nhà.");
      setEditOpen(false);
      await invalidate();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, house.id);
      toast.error(
        getErrorMessage(
          error,
          "Không thể lưu thông tin nhà. Vui lòng thử lại.",
          "Không thể lưu thông tin nhà vì nhà vừa được thay đổi ở nơi khác hoặc đang chờ duyệt. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  const paymentMutation = useMutation({
    mutationFn: (input: UpdateHousePaymentSettingsInput) =>
      landlordPropertyApi.updatePaymentSettings(house.id, input),
    onSuccess: async () => {
      toast.success("Đã lưu cấu hình thanh toán.");
      await invalidate();
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, house.id);
      toast.error(
        getErrorMessage(
          error,
          "Không thể lưu cấu hình thanh toán. Vui lòng thử lại.",
          "Không thể lưu cấu hình thanh toán vì nhà hoặc tài khoản ngân hàng vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  const visibilityMutation = useMutation({
    mutationFn: (visibility: "published" | "hidden") =>
      landlordPropertyApi.setVisibility(house.id, visibility),
    onSuccess: async (_, visibility) => {
      toast.success(
        visibility === "published" ? "Đã đăng lại tin." : "Đã ẩn tin đăng.",
      );
      await invalidate();
    },
    onError: (error, visibility) => {
      refreshOnConflict(queryClient, error, house.id);
      const action =
        visibility === "published"
          ? "Không thể đăng lại tin"
          : "Không thể ẩn tin đăng";
      toast.error(
        getErrorMessage(
          error,
          `${action}. Vui lòng thử lại.`,
          `${action} vì trạng thái nhà vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`,
        ),
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => landlordPropertyApi.deleteHouse(house.id),
    onSuccess: () => {
      toast.success("Đã xóa nhà.");
      void queryClient.invalidateQueries({ queryKey: queryKeys.houses() });
      navigate("/houses");
    },
    onError: (error) => {
      refreshOnConflict(queryClient, error, house.id);
      toast.error(
        getErrorMessage(
          error,
          "Không thể xóa nhà. Vui lòng thử lại.",
          "Không thể xóa nhà vì nhà vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.",
        ),
      );
    },
  });

  const paymentDirty =
    allowDirectPayment !== house.allowDirectPayment ||
    defaultBankAccountId !==
      (house.defaultBankAccountId === null
        ? ""
        : String(house.defaultBankAccountId));

  const paymentBlocked = !canManage || locked;
  const needsBank = allowDirectPayment && activeAccounts.length === 0;

  const chosenAccount = activeAccounts.find(
    (account) => String(account.id) === defaultBankAccountId,
  );

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="space-y-4">
        <section className="surface-panel p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Thông tin nhà
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Tên, địa chỉ và mô tả hiển thị với người thuê.
              </p>
            </div>
            {canManage ? (
              <Button
                size="sm"
                variant="outline"
                leftIcon={<Pencil className="size-3.5" strokeWidth={1.9} aria-hidden />}
                onClick={() => setEditOpen(true)}
                disabled={locked}
              >
                Sửa
              </Button>
            ) : null}
          </div>

          <dl className="mt-4 space-y-2.5 text-sm">
            <Row label="Tên nhà" value={house.name} />
            <Row label="Loại nhà" value={propertyTypeLabel(house.propertyType)} />
            <Row label="Địa chỉ" value={formatHouseLocation(house)} />
            <Row
              label="Mô tả"
              value={house.description ?? "Chưa cập nhật"}
            />
            <Row label="Nội quy" value={house.rules ?? "Chưa cập nhật"} />
            <Row label="Chỗ để xe" value={house.parkingInfo ?? "Chưa cập nhật"} />
            <Row label="Giờ đóng cổng" value={house.curfewInfo ?? "Chưa cập nhật"} />
            <div className="flex gap-2">
              <dt className="w-28 shrink-0 text-xs text-muted-foreground">
                Trạng thái tin
              </dt>
              <dd>
                <StatusBadge domain="listing" status={house.listingStatus} />
              </dd>
            </div>
          </dl>
        </section>

        <section className="surface-panel p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary">
              <CreditCard className="size-4" strokeWidth={1.9} aria-hidden />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Thanh toán
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Cho phép người thuê chuyển khoản trực tiếp và chọn tài khoản
                nhận tiền mặc định.
              </p>
            </div>
          </div>

          {paymentBlocked ? (
            <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
              {locked
                ? "Gói quản lý đang bị khóa nên không thể thay đổi cấu hình thanh toán."
                : "Bạn không có quyền thay đổi cấu hình thanh toán."}
            </p>
          ) : null}

          <div className="mt-4 space-y-4">
            <label className="flex items-start gap-2.5 rounded-xl border border-border p-3">
              <input
                type="checkbox"
                className="mt-0.5 size-4 accent-[var(--color-primary)]"
                checked={allowDirectPayment}
                onChange={(event) => setAllowDirectPayment(event.target.checked)}
                disabled={paymentBlocked}
              />
              <span>
                <span className="block text-sm font-medium text-foreground">
                  Cho phép thanh toán trực tiếp
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Người thuê chuyển khoản vào tài khoản của bạn thay vì qua cổng
                  thanh toán.
                </span>
              </span>
            </label>

            <div>
              <label
                htmlFor="default-bank-account"
                className="mb-1 block text-sm font-medium text-foreground"
              >
                Tài khoản nhận tiền mặc định
              </label>
              <SelectMenu
                id="default-bank-account"
                ariaLabel="Tài khoản nhận tiền mặc định"
                className="h-10 w-full"
                value={defaultBankAccountId}
                onChange={setDefaultBankAccountId}
                disabled={paymentBlocked || accountsQuery.isLoading}
                options={[
                  { value: "", label: "Không chọn" },
                  ...activeAccounts.map((account) => ({
                    value: String(account.id),
                    label: `${account.bankName} · ${account.accountNumberMasked} · ${account.accountHolder}`,
                  })),
                ]}
              />
              {house.defaultBankAccountId !== null && chosenAccount === undefined ? (
                <p className="mt-1 text-xs text-status-amber-fg">
                  Tài khoản đang gắn (#{house.defaultBankAccountId}) đã ngừng hoạt
                  động hoặc không còn trong danh sách.
                </p>
              ) : null}
            </div>

            {needsBank ? (
              <div className="flex flex-col gap-2 rounded-xl border border-status-amber-fg/25 bg-status-amber-bg/60 px-3 py-2.5 text-xs text-status-amber-fg sm:flex-row sm:items-center sm:justify-between">
                <span className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden />
                  Bạn cần thêm tài khoản ngân hàng đang hoạt động trước khi bật
                  thanh toán trực tiếp.
                </span>
                <Link
                  to="/bank-accounts"
                  className="inline-flex items-center gap-1 font-semibold text-status-amber-fg underline-offset-2 hover:underline"
                >
                  Thêm tài khoản
                  <ExternalLink className="size-3" strokeWidth={2} aria-hidden />
                </Link>
              </div>
            ) : null}

            {chosenAccount !== undefined ? (
              <div className="rounded-xl border border-border bg-muted/40 p-3.5">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <Landmark className="size-3.5" strokeWidth={1.9} aria-hidden />
                  Thông tin chuyển khoản
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {chosenAccount.bankName}
                  <br />
                  Số tài khoản: {chosenAccount.accountNumberMasked}
                  <br />
                  Chủ tài khoản: {chosenAccount.accountHolder}
                </p>
              </div>
            ) : null}

            {!paymentBlocked ? (
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  loading={paymentMutation.isPending}
                  disabled={!paymentDirty || needsBank}
                  onClick={() =>
                    paymentMutation.mutate({
                      allowDirectPayment,
                      defaultBankAccountId:
                        defaultBankAccountId === ""
                          ? null
                          : Number(defaultBankAccountId),
                    })
                  }
                >
                  Lưu cấu hình
                </Button>
                {paymentDirty ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={paymentMutation.isPending}
                    onClick={() => {
                      setAllowDirectPayment(house.allowDirectPayment);
                      setDefaultBankAccountId(
                        house.defaultBankAccountId === null
                          ? ""
                          : String(house.defaultBankAccountId),
                      );
                    }}
                  >
                    Hoàn tác
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      </div>

      <aside className="space-y-4">
        <section className="surface-panel p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-foreground">Hiển thị nhà</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {house.listingStatus === "published"
              ? "Nhà đang được phép hiển thị công khai. Ẩn nhà sẽ tạm gỡ khỏi chợ thuê."
              : "Nhà chưa hiển thị công khai. Đăng lại chỉ khả dụng khi nhà đã được duyệt trước đó."}
          </p>
          {canManage ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {house.listingStatus === "published" ? (
                <Button
                  size="sm"
                  variant="outline"
                  loading={visibilityMutation.isPending}
                  disabled={locked}
                  leftIcon={<EyeOff className="size-3.5" strokeWidth={1.9} aria-hidden />}
                  onClick={() => visibilityMutation.mutate("hidden")}
                >
                  Ẩn nhà
                </Button>
              ) : house.listingStatus === "hidden" ? (
                <Button
                  size="sm"
                  loading={visibilityMutation.isPending}
                  disabled={locked}
                  leftIcon={<Eye className="size-3.5" strokeWidth={1.9} aria-hidden />}
                  onClick={() => visibilityMutation.mutate("published")}
                >
                  Đăng lại nhà
                </Button>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Dùng nút “Gửi duyệt nhà” ở tab Tổng quan khi nhà đã sẵn sàng.
                </p>
              )}
            </div>
          ) : null}
        </section>

        {subscription !== undefined ? (
          <section className="surface-panel p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Gói quản lý
            </h2>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-xs text-muted-foreground">Trạng thái</span>
              <StatusBadge domain="subscription" status={subscription.status} />
            </div>
            <Link
              to="/subscription"
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Quản lý gói
              <ExternalLink className="size-3" strokeWidth={2} aria-hidden />
            </Link>
          </section>
        ) : null}

        {canManage ? (
          <section className="rounded-2xl border border-destructive/25 bg-destructive/[0.03] p-4 sm:p-5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-destructive">
              <AlertTriangle className="size-4" strokeWidth={1.9} aria-hidden />
              Vùng nguy hiểm
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Xóa nhà chỉ thực hiện được khi không còn phòng, hợp đồng hoặc hóa
              đơn liên quan. Hành động này không thể hoàn tác.
            </p>
            <Button
              size="sm"
              variant="destructive"
              className="mt-3"
              disabled={locked}
              leftIcon={<Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden />}
              onClick={() => setDeleteOpen(true)}
            >
              Xóa nhà
            </Button>
          </section>
        ) : null}
      </aside>

      <HouseFormModal
        open={editOpen}
        onOpenChange={setEditOpen}
        house={house}
        onSubmit={async (input) => {
          await updateMutation.mutateAsync(input);
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Xóa nhà ${house.name}?`}
        description="Toàn bộ cấu hình nhà sẽ bị xóa. Việc xóa có thể bị từ chối nếu còn dữ liệu liên quan."
        confirmLabel="Xóa nhà"
        variant="destructive"
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
      />
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-28 shrink-0 text-xs text-muted-foreground">{label}</dt>
      <dd className="min-w-0 flex-1 text-sm leading-relaxed text-foreground">
        {value}
      </dd>
    </div>
  );
}

