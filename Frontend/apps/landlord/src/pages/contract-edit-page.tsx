import type { ContractDetail } from "@repo/types";
import { useQuery } from "@tanstack/react-query";
import { Button, EmptyState, TextField } from "@repo/ui";
import { Select } from "../components/ui/select";
import { ArrowLeft, FileSignature, Save, SearchX } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ContractTermsFields,
  termsFromContract,
  termsPayload,
  validateTerms,
  type ContractTermsErrors,
  type ContractTermsValues,
} from "../components/contracts/contract-form-fields";
import { SubscriptionLockBanner } from "../components/ui/subscription-lock-banner";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, LoadingBlock, PageSkeleton } from "../components/ui/states";
import { useContractActions, useContractDetail } from "../hooks/use-contracts";
import { useHouseWritable } from "../hooks/use-house-writable";
import { usePermissions } from "../hooks/use-permissions";
import { formatVnd } from "../lib/format";
import { landlordDepositApi } from "../lib/lease-api";
import { queryKeys } from "../lib/query-keys";
import { PERMISSION_CODES } from "../lib/permissions";

export function ContractEditPage() {
  const params = useParams();
  const permissions = usePermissions();
  const detailQuery = useContractDetail(
    Number.isInteger(Number(params.contractId)) && Number(params.contractId) > 0
      ? Number(params.contractId)
      : null,
  );

  if (permissions.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  if (!permissions.has(PERMISSION_CODES.CONTRACT_MANAGE)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Sửa hợp đồng" />
        <EmptyState
          icon={<SearchX className="size-5" strokeWidth={1.8} />}
          title="Bạn không có quyền sửa hợp đồng"
          description="Liên hệ chủ tài khoản để được cấp quyền quản lý hợp đồng."
        />
      </div>
    );
  }

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Sửa hợp đồng" />
        <LoadingBlock label="Đang tải hợp đồng..." rows={6} />
      </div>
    );
  }

  if (detailQuery.isError || detailQuery.data === undefined) {
    return (
      <div className="space-y-5">
        <PageHeader title="Sửa hợp đồng" />
        <ErrorBlock
          error={detailQuery.error}
          onRetry={() => void detailQuery.refetch()}
          retrying={detailQuery.isFetching}
          title="Không thể tải hợp đồng"
        />
      </div>
    );
  }

  return <ContractEditForm contract={detailQuery.data} />;
}

function ContractEditForm({ contract }: { contract: ContractDetail }) {
  const navigate = useNavigate();
  const actions = useContractActions(contract.id);
  const subscription = useHouseWritable(contract.room.house.id);
  const locked = subscription.locked;
  const [terms, setTerms] = useState<ContractTermsValues>(() =>
    termsFromContract(contract),
  );
  const [errors, setErrors] = useState<ContractTermsErrors>({});
  const [tenantPhone, setTenantPhone] = useState(contract.tenant.phone ?? "");
  const [phoneError, setPhoneError] = useState<string | undefined>(undefined);
  const [depositChoice, setDepositChoice] = useState("");
  const [dirty, setDirty] = useState(false);

  const depositsQuery = useQuery({
    queryKey: [...queryKeys.houseDeposits(contract.room.house.id), "held"],
    queryFn: () =>
      landlordDepositApi.list(contract.room.house.id, {
        status: "held",
        limit: 100,
      }),
    enabled: contract.status === "draft",
    staleTime: 30_000,
  });

  const roomDeposits = (depositsQuery.data?.items ?? []).filter(
    (deposit) => deposit.room.id === contract.room.id,
  );

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const backPath = `/houses/${contract.room.house.id}/contracts/${contract.id}`;

  if (contract.status !== "draft") {
    return (
      <div className="space-y-5">
        <PageHeader
          breadcrumbs={[
            { label: "Nhà trọ", to: "/houses" },
            {
              label: contract.room.house.name,
              to: `/houses/${contract.room.house.id}`,
            },
            { label: "Hợp đồng", to: `/houses/${contract.room.house.id}/contracts` },
            {
              label: contract.contractCode,
              to: backPath,
            },
            { label: "Sửa" },
          ]}
          title="Sửa hợp đồng"
        />
        <EmptyState
          icon={<FileSignature className="size-5" strokeWidth={1.8} />}
          title="Hợp đồng không thể chỉnh sửa"
          description="Chỉ hợp đồng ở trạng thái nháp mới được sửa. Hợp đồng đã gửi ký hoặc có hiệu lực cần dùng thao tác gia hạn / chấm dứt."
          action={
            <Link to={backPath}>
              <Button variant="outline">Về chi tiết hợp đồng</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const submit = async () => {
    const termErrors = validateTerms(terms);
    setErrors(termErrors);
    const nextPhoneError =
      tenantPhone.trim() === ""
        ? "Nhập số điện thoại khách thuê."
        : !/^(\+84|0)\d{9}$/.test(tenantPhone.replace(/[\s.-]/g, ""))
          ? "Số điện thoại không hợp lệ (VD: 0901234567)."
          : undefined;
    setPhoneError(nextPhoneError);
    if (Object.keys(termErrors).length > 0 || nextPhoneError !== undefined) return;

    const payload = {
      tenantPhone: tenantPhone.replace(/[\s.-]/g, ""),
      ...termsPayload(terms),
      ...(depositChoice === ""
        ? {}
        : { depositId: depositChoice === "none" ? null : Number(depositChoice) }),
    };

    try {
      await actions.update.mutateAsync({
        contractId: contract.id,
        houseId: contract.room.house.id,
        input: payload,
      });
      navigate(backPath);
    } catch {
      // Hook surfaces the error and refreshes stale data.
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: "Nhà trọ", to: "/houses" },
          {
            label: contract.room.house.name,
            to: `/houses/${contract.room.house.id}`,
          },
          { label: "Hợp đồng", to: `/houses/${contract.room.house.id}/contracts` },
          { label: contract.contractCode, to: backPath },
          { label: "Sửa" },
        ]}
        title={
          <span className="font-mono text-lg tracking-wide sm:text-xl">
            Sửa {contract.contractCode}
          </span>
        }
        description={`Phòng ${contract.room.roomNumber} · ${contract.room.house.name}`}
        actions={
          <Link to={backPath}>
            <Button variant="ghost" leftIcon={<ArrowLeft />}>
              Quay lại
            </Button>
          </Link>
        }
      />

      {locked ? (
        <SubscriptionLockBanner description="Gia hạn gói quản lý của nhà này để chỉnh sửa hợp đồng." />
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <section className="surface-panel space-y-4 p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Khách thuê
            </h2>
            <TextField
              label="Số điện thoại khách thuê"
              inputMode="tel"
              value={tenantPhone}
              onChange={(event) => {
                setTenantPhone(event.target.value);
                setPhoneError(undefined);
                setDirty(true);
              }}
              error={phoneError}
              required
              hint="Đổi SĐT sẽ chuyển hợp đồng sang tài khoản khách thuê khác."
            />

            {roomDeposits.length > 0 ? (
              <Select
                label="Cọc liên kết"
                value={depositChoice}
                onChange={(event) => {
                  setDepositChoice(event.target.value);
                  setDirty(true);
                }}
                hint="Chỉ áp dụng cọc đang giữ của phòng này."
                optional
              >
                <option value="">Giữ nguyên liên kết hiện tại</option>
                <option value="none">Bỏ liên kết cọc</option>
                {roomDeposits.map((deposit) => (
                  <option key={deposit.id} value={String(deposit.id)}>
                    {deposit.depositCode} · {deposit.tenant.fullName ?? "Khách"} ·{" "}
                    {formatVnd(deposit.amount)}
                  </option>
                ))}
              </Select>
            ) : null}
          </section>

          <section className="surface-panel p-4 sm:p-5">
            <h2 className="mb-4 text-sm font-semibold text-foreground">
              Điều khoản hợp đồng
            </h2>
            <ContractTermsFields
              values={terms}
              errors={errors}
              onChange={(key, value) => {
                setTerms((current) => ({ ...current, [key]: value }));
                setDirty(true);
              }}
            />
          </section>
        </div>

        <aside className="space-y-3">
          <div className="rounded-xl border border-dashed border-border bg-card/60 p-4 text-xs text-muted-foreground">
            <p className="text-[11px] font-medium tracking-wide uppercase">
              Lưu ý
            </p>
            <ul className="mt-2 space-y-1.5 leading-relaxed">
              <li>Chỉ hợp đồng nháp mới được chỉnh sửa.</li>
              <li>
                Giá thuê đã có hiệu lực nên đổi qua thao tác “Điều chỉnh giá”.
              </li>
              <li>Tiền cọc chỉ được điều chỉnh trong giai đoạn nháp.</li>
            </ul>
          </div>
          <div className="flex flex-col gap-2">
            <Button
              onClick={() => void submit()}
              loading={actions.update.isPending}
              disabled={locked}
              leftIcon={<Save />}
              fullWidth
            >
              Lưu thay đổi
            </Button>
            <Button variant="ghost" fullWidth onClick={() => navigate(backPath)}>
              Huỷ
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}
