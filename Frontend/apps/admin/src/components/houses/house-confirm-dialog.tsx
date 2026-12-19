import { ConfirmDialog, toast } from "@repo/ui";
import { Info, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  getHouseReviewErrorCode,
  getHouseReviewErrorMessage,
  shouldRefetchHouseOnError,
  useApproveHouseMutation,
  useRestoreHouseMutation,
} from "../../lib/house-review-mutations";

export type HouseConfirmKind = "approve" | "restore";

export interface HouseConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houseId: number;
  houseName: string;
  landlordId: number;
  kind: HouseConfirmKind;
}

export function HouseConfirmDialog({
  open,
  onOpenChange,
  houseId,
  houseName,
  landlordId,
  kind,
}: HouseConfirmDialogProps) {
  const approveMutation = useApproveHouseMutation();
  const restoreMutation = useRestoreHouseMutation();
  const isApprove = kind === "approve";
  const mutation = isApprove ? approveMutation : restoreMutation;
  const [kycBlocked, setKycBlocked] = useState(false);

  const handleOpenChange = (next: boolean) => {
    if (!next) setKycBlocked(false);
    onOpenChange(next);
  };

  const handleConfirm = async () => {
    try {
      if (isApprove) {
        await approveMutation.mutateAsync({ houseId });
        toast.success(`Đã duyệt và đăng công khai nhà ${houseName}.`);
        return;
      }

      const house = await restoreMutation.mutateAsync({ houseId });

      toast.success(
        house.listingStatus === "pending_review"
          ? `Đã bỏ ẩn nhà ${houseName}. Nhà quay về trạng thái chờ duyệt do chủ trọ chưa được duyệt KYC.`
          : `Đã bỏ ẩn nhà ${houseName} và hiển thị công khai trở lại.`,
      );
    } catch (error) {
      const code = getHouseReviewErrorCode(error);

      if (code === "LANDLORD_KYC_REQUIRED") {
        setKycBlocked(true);
        toast.error(
          "Chủ trọ chưa được duyệt KYC. Vui lòng duyệt hồ sơ chủ trọ trước khi thực hiện thao tác này.",
        );
        throw error;
      }

      toast.error(getHouseReviewErrorMessage(error));

      if (shouldRefetchHouseOnError(error)) {
        handleOpenChange(false);
        return;
      }

      throw error;
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) handleOpenChange(next);
      }}
      title={isApprove ? "Duyệt nhà?" : "Bỏ ẩn nhà?"}
      description={
        isApprove
          ? `Nhà ${houseName} (chủ trọ #${landlordId}) sẽ được duyệt và đăng công khai.`
          : `Nhà ${houseName} (chủ trọ #${landlordId}) sẽ được bỏ ẩn.`
      }
      confirmLabel={isApprove ? "Duyệt nhà" : "Bỏ ẩn"}
      variant="primary"
      loading={mutation.isPending}
      onConfirm={handleConfirm}
    >
      {isApprove ? (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Hệ thống sẽ kiểm tra hồ sơ KYC của chủ trọ và điều kiện hiển thị của
            nhà trước khi đăng công khai.
          </span>
        </div>
      ) : (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Nếu chủ trọ chưa được duyệt KYC, nhà sẽ quay về trạng thái chờ
            duyệt thay vì hiển thị công khai.
          </span>
        </div>
      )}

      {kycBlocked ? (
        <div
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg bg-status-yellow-bg px-3 py-2 text-xs leading-relaxed text-status-yellow-fg"
        >
          <TriangleAlert
            className="mt-0.5 size-3.5 shrink-0"
            strokeWidth={1.9}
            aria-hidden
          />
          <span>
            Chủ trọ chưa được duyệt KYC.{" "}
            <Link
              to={`/landlord-applications/${landlordId}`}
              onClick={() => handleOpenChange(false)}
              className="font-medium underline underline-offset-2 hover:text-foreground focus-visible:rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Mở hồ sơ chủ trọ
            </Link>{" "}
            để duyệt trước khi thực hiện thao tác này.
          </span>
        </div>
      ) : null}
    </ConfirmDialog>
  );
}
