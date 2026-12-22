"use client";

import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { toApiError, getApiErrorMessage } from "@repo/api-client";
import { Alert } from "@/components/feedback/alert";
import { EmptyState } from "@/components/data/empty-state";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/data/status-badge";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import {
  FinanceSection,
  GeneralSection,
  OccupantsSection,
  RentChangesSection,
} from "./contract-sections";
import { HandoversSection } from "./handover-section";
import { useContractDetail } from "./queries";
import { SignedFileButton } from "./signed-file-button";
import { ContractReviewSection } from "../reviews/contract-review-section";

function DetailSkeleton() {
  return (
    <div aria-hidden className="space-y-5">
      <div className="space-y-3 pb-2">
        <div className="h-4 w-40 animate-pulse rounded bg-muted" />
        <div className="h-8 w-64 animate-pulse rounded bg-muted" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="space-y-4">
          <div className="h-48 animate-pulse rounded-2xl border border-border bg-surface-raised" />
          <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface-raised" />
          <div className="h-40 animate-pulse rounded-2xl border border-border bg-surface-raised" />
        </div>
        <div className="space-y-4">
          <div className="h-56 animate-pulse rounded-2xl border border-border bg-surface-raised" />
          <div className="h-32 animate-pulse rounded-2xl border border-border bg-surface-raised" />
        </div>
      </div>
    </div>
  );
}

function ContractFootnote() {
  return (
    <p className="px-1 text-xs text-muted-foreground">
      Tiền thuê hiển thị theo hợp đồng. Số tiền thực tế cần đóng được ghi trên{" "}
      <Link
        href="/tai-khoan/hoa-don"
        className="font-medium text-primary underline-offset-4 hover:underline"
      >
        hóa đơn
      </Link>
      .
    </p>
  );
}

function NotTenantContract() {
  return (
    <EmptyState
      icon={<FileText className="size-6" aria-hidden />}
      title="Hợp đồng không thuộc tài khoản của bạn"
      description="Hợp đồng này không gắn với tài khoản người thuê của bạn."
      action={
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            nativeButton={false}
            variant="outline"
            render={<Link href="/tai-khoan/hop-dong" />}
            className="gap-1.5"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Về danh sách hợp đồng
          </Button>
        </div>
      }
    />
  );
}

export function ContractDetailPage({ contractId }: { contractId: number }) {
  const query = useContractDetail(Number.isFinite(contractId) ? contractId : null);
  const { user } = useSession();

  if (query.isPending) {
    return <DetailSkeleton />;
  }

  if (query.isError) {
    const status = toApiError(query.error).status;

    if (status === 404) {
      return (
        <EmptyState
          icon={<FileText className="size-6" aria-hidden />}
          title="Không tìm thấy hợp đồng"
          description="Hợp đồng này không tồn tại hoặc bạn không có quyền xem."
          action={
            <Button
              nativeButton={false}
              render={<Link href="/tai-khoan/hop-dong" />}
              className="gap-1.5"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Về danh sách hợp đồng
            </Button>
          }
        />
      );
    }

    return (
      <Alert variant="destructive" title="Không tải được hợp đồng">
        <p>{getApiErrorMessage(query.error)}</p>
        <Button
          variant="outline"
          size="sm"
          className="mt-3"
          onClick={() => {
            void query.refetch();
          }}
        >
          <RefreshCw className="size-3.5" aria-hidden />
          Thử lại
        </Button>
      </Alert>
    );
  }

  const contract = query.data;

  if (user === null) {
    return <DetailSkeleton />;
  }

  const isTenantParty =
    user.id === contract.tenant.id ||
    contract.occupants.some((occupant) => occupant.userId === user.id);

  if (!isTenantParty) {
    return <NotTenantContract />;
  }

  const isActive = contract.status === "active";
  const hasPdf = contract.contractPdfMediaId !== null;
  const showActions = hasPdf || isActive;
  const canRequestMoveOut =
    isActive &&
    (user.id === contract.tenant.id ||
      contract.occupants.some(
        (occupant) =>
          occupant.userId === user.id &&
          occupant.isRepresentative &&
          occupant.moveOutDate === null,
      ));

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Hợp đồng", href: "/tai-khoan/hop-dong" },
              { label: contract.contractCode },
            ]}
          />
        }
        title={`Hợp đồng ${contract.contractCode}`}
        description={`Phòng ${contract.room.roomNumber} · ${contract.room.house.name}`}
        actions={<StatusBadge domain="contract" status={contract.status} withDot />}
      />

      {contract.status === "pending_signature" && (
        <Alert variant="warning" title="Hợp đồng đang chờ ký">
          Chủ nhà đã gửi hợp đồng cho bạn. Hãy kiểm tra kỹ điều khoản, thông tin
          người ở và liên hệ chủ nhà để hoàn tất ký kết.
        </Alert>
      )}

      {contract.status === "terminated" &&
        contract.terminationReason !== null &&
        contract.terminationReason.trim() !== "" && (
          <Alert variant="destructive" title="Hợp đồng đã chấm dứt">
            {contract.terminationReason}
          </Alert>
        )}

      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-2">
          <GeneralSection contract={contract} />
          <FinanceSection contract={contract} />
        </div>

        <div
          className={
            showActions
              ? "grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start"
              : "space-y-4"
          }
        >
          <div className="space-y-4">
            <OccupantsSection contract={contract} />
            <RentChangesSection contract={contract} />
            <HandoversSection contract={contract} />
            <ContractReviewSection
              contractId={contract.id}
              contractStatus={contract.status}
              houseId={contract.room.house.id}
              houseName={contract.room.house.name}
              landlordId={contract.landlord.id}
              landlordName={contract.landlord.fullName}
            />
          </div>

          {showActions && (
            <aside className="space-y-4 lg:sticky lg:top-24">
              <section
                aria-labelledby="contract-actions-title"
                className="overflow-hidden rounded-2xl border border-border bg-surface-raised shadow-card"
              >
                <div className="border-b border-border/70 px-4 py-3.5">
                  <h2
                    id="contract-actions-title"
                    className="text-h3 font-bold text-foreground"
                  >
                    Thao tác
                  </h2>
                </div>
                <div className="space-y-2 px-4 py-4">
                  {hasPdf && contract.contractPdfMediaId !== null && (
                    <SignedFileButton
                      mediaId={contract.contractPdfMediaId}
                      label="Tải hợp đồng PDF"
                      size="lg"
                      className="h-10 w-full justify-center"
                      variant="default"
                      notFoundMessage="Hợp đồng chưa có bản PDF, vui lòng liên hệ chủ trọ."
                    />
                  )}
                  {canRequestMoveOut && (
                    <Button
                      variant="outline"
                      size="lg"
                      className="h-10 w-full justify-center gap-1.5"
                      nativeButton={false}
                      render={
                        <Link
                          href={`/tai-khoan/tra-phong?contractId=${contract.id}`}
                        />
                      }
                    >
                      <LogOut className="size-4" aria-hidden />
                      Yêu cầu trả phòng
                    </Button>
                  )}
                  <p className="flex items-start gap-1.5 pt-1 text-xs text-muted-foreground">
                    <ShieldCheck
                      className="mt-0.5 size-3.5 shrink-0"
                      aria-hidden
                    />
                    Hợp đồng và biên bản là căn cứ pháp lý khi bạn trả phòng.
                  </p>
                </div>
              </section>

              <ContractFootnote />
            </aside>
          )}
        </div>

        {!showActions && <ContractFootnote />}
      </div>
    </div>
  );
}
