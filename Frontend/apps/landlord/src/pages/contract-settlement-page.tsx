import { Button, EmptyState } from "@repo/ui";
import { ArrowLeft, Scale } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { SettlementWorkspace } from "../components/settlements/settlement-workspace";
import { PageHeader } from "../components/ui/page-header";
import { ErrorBlock, LoadingBlock } from "../components/ui/states";
import { useContractDetail } from "../hooks/use-contracts";

export function ContractSettlementPage() {
  const params = useParams();
  const contractIdRaw = Number(params.contractId);
  const contractId =
    Number.isInteger(contractIdRaw) && contractIdRaw > 0 ? contractIdRaw : null;
  const routeHouseIdRaw = Number(params.houseId);
  const routeHouseId =
    Number.isInteger(routeHouseIdRaw) && routeHouseIdRaw > 0
      ? routeHouseIdRaw
      : null;

  const contractQuery = useContractDetail(contractId);
  const contract = contractQuery.data;
  const houseId = routeHouseId ?? contract?.room.house.id ?? null;
  const contractsHref =
    routeHouseId === null ? "/contracts" : `/houses/${routeHouseId}/contracts`;
  const contractHref =
    routeHouseId === null
      ? `/contracts/${contractId ?? 0}`
      : `/houses/${routeHouseId}/contracts/${contractId ?? 0}`;

  if (contractId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Quyết toán hợp đồng" />
        <EmptyState
          icon={<Scale className="size-5" strokeWidth={1.8} />}
          title="Hợp đồng không tồn tại"
          description="Đường dẫn không hợp lệ. Quay lại danh sách hợp đồng."
          action={
            <Link to={contractsHref}>
              <Button variant="outline">Danh sách hợp đồng</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (contractQuery.isLoading) {
    return (
      <div className="space-y-5">
        <PageHeader title="Quyết toán hợp đồng" />
        <LoadingBlock label="Đang tải hợp đồng..." rows={5} />
      </div>
    );
  }

  if (contractQuery.isError || contract === undefined || houseId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Quyết toán hợp đồng" />
        <ErrorBlock
          error={contractQuery.error}
          title="Không tải được hợp đồng"
          onRetry={() => void contractQuery.refetch()}
          retrying={contractQuery.isFetching}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: "Nhà trọ", to: "/houses" },
          {
            label: contract.room.house.name,
            to: `/houses/${houseId}?tab=overview`,
          },
          { label: "Hợp đồng", to: contractsHref },
          { label: contract.contractCode, to: contractHref },
          { label: "Quyết toán" },
        ]}
        title="Quyết toán hợp đồng"
        description={`Chốt tiền cọc, khấu trừ và công nợ cho hợp đồng ${contract.contractCode}.`}
        actions={
          <Link to={contractHref}>
            <Button variant="ghost" leftIcon={<ArrowLeft />}>
              Chi tiết hợp đồng
            </Button>
          </Link>
        }
      />

      <SettlementWorkspace contractId={contractId} houseId={houseId} />
    </div>
  );
}
