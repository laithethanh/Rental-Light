import { Button, EmptyState } from "@repo/ui";
import { Select } from "../components/ui/select";
import { ArrowLeft, Building2, SearchX } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ContractWizard } from "../components/contracts/contract-wizard";
import { SubscriptionLockBanner } from "../components/ui/subscription-lock-banner";
import { PageHeader } from "../components/ui/page-header";
import { PageSkeleton } from "../components/ui/states";
import { useHouseWritable } from "../hooks/use-house-writable";
import { usePermissions } from "../hooks/use-permissions";
import { useHouseContext } from "../lib/house-context";
import { PERMISSION_CODES } from "../lib/permissions";

export function ContractWizardPage() {
  const params = useParams();
  const navigate = useNavigate();
  const houseContext = useHouseContext();
  const permissions = usePermissions();
  const [pickedHouseId, setPickedHouseId] = useState<string>("");

  const routeHouseIdRaw = Number(params.houseId);
  const routeHouseId =
    Number.isInteger(routeHouseIdRaw) && routeHouseIdRaw > 0
      ? routeHouseIdRaw
      : null;
  const houseId = routeHouseId ?? houseContext.selectedHouseId;
  const house =
    houseContext.houses.find((item) => item.id === houseId) ?? null;
  const subscription = useHouseWritable(houseId);

  if (permissions.isLoading || houseContext.isLoading) {
    return <PageSkeleton showMetrics={false} />;
  }

  if (!permissions.has(PERMISSION_CODES.CONTRACT_MANAGE)) {
    return (
      <div className="space-y-5">
        <PageHeader title="Tạo hợp đồng" />
        <EmptyState
          icon={<SearchX className="size-5" strokeWidth={1.8} />}
          title="Bạn không có quyền tạo hợp đồng"
          description="Liên hệ chủ tài khoản để được cấp quyền quản lý hợp đồng."
        />
      </div>
    );
  }

  if (houseId === null) {
    return (
      <div className="space-y-5">
        <PageHeader title="Tạo hợp đồng" />
        <div className="surface-panel mx-auto max-w-md space-y-4 p-5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-secondary text-secondary-foreground">
              <Building2 className="size-4" strokeWidth={1.9} aria-hidden />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Chọn nhà trọ
              </h2>
              <p className="text-xs text-muted-foreground">
                Hợp đồng thuộc một phòng trong nhà trọ.
              </p>
            </div>
          </div>
          {houseContext.houses.length === 0 ? (
            <EmptyState
              compact
              icon={<Building2 className="size-5" strokeWidth={1.8} />}
              title="Chưa có nhà trọ nào"
              description="Tạo nhà trọ và phòng trước khi lập hợp đồng."
              action={
                <Link to="/houses">
                  <Button size="sm" variant="outline">
                    Quản lý nhà trọ
                  </Button>
                </Link>
              }
            />
          ) : (
            <>
              <Select
                label="Nhà trọ"
                value={pickedHouseId}
                onChange={(event) => setPickedHouseId(event.target.value)}
              >
                <option value="">Chọn nhà trọ</option>
                {houseContext.houses.map((item) => (
                  <option key={item.id} value={String(item.id)}>
                    {item.name}
                  </option>
                ))}
              </Select>
              <Button
                fullWidth
                disabled={pickedHouseId === ""}
                onClick={() =>
                  navigate(`/houses/${Number(pickedHouseId)}/contracts/new`)
                }
              >
                Tiếp tục
              </Button>
            </>
          )}
        </div>
      </div>
    );
  }

  const basePath = `/houses/${houseId}`;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumbs={[
          { label: "Nhà trọ", to: "/houses" },
          { label: house?.name ?? "Nhà trọ", to: basePath },
          { label: "Hợp đồng", to: `${basePath}/contracts` },
          { label: "Tạo mới" },
        ]}
        title="Tạo hợp đồng thuê"
        description="Chọn phòng, khách thuê rồi thiết lập điều khoản. Hợp đồng tạo ra ở trạng thái nháp."
        actions={
          <Link to={`${basePath}/contracts`}>
            <Button variant="ghost" leftIcon={<ArrowLeft />}>
              Danh sách
            </Button>
          </Link>
        }
      />
      {subscription.locked ? (
        <SubscriptionLockBanner description="Gia hạn gói quản lý của nhà này để tạo hợp đồng mới." />
      ) : null}
      <ContractWizard
        houseId={houseId}
        house={house}
        basePath={basePath}
        listPath={`${basePath}/contracts`}
        locked={subscription.locked}
      />
    </div>
  );
}
