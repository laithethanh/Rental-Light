import { ConfirmDialog, toast } from "@repo/ui";
import { Info, TriangleAlert } from "lucide-react";
import {
  getLandlordKycErrorCode,
  getLandlordMutationErrorMessage,
  shouldRefetchLandlordApplicationOnError,
  useApproveLandlordMutation,
  useReinstateLandlordMutation,
} from "../../lib/landlord-kyc-mutations";

export type LandlordKycConfirmKind = "approve" | "reinstate";

export interface LandlordKycConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number;
  userName: string;
  kind: LandlordKycConfirmKind;
  identityComplete: boolean;
  missingIdentityItems: readonly string[];
}

export function LandlordKycConfirmDialog({
  open,
  onOpenChange,
  userId,
  userName,
  kind,
  identityComplete,
  missingIdentityItems,
}: LandlordKycConfirmDialogProps) {
  const approveMutation = useApproveLandlordMutation();
  const reinstateMutation = useReinstateLandlordMutation();
  const isApprove = kind === "approve";
  const mutation = isApprove ? approveMutation : reinstateMutation;

  const handleConfirm = async () => {
    try {
      await mutation.mutateAsync({ userId });
      toast.success(
        isApprove
          ? `Đã duyệt hồ sơ chủ trọ của ${userName}.`
          : `Đã phục hồi tài khoản chủ trọ ${userName}.`,
      );
    } catch (error) {
      const code = getLandlordKycErrorCode(error);

      if (code === "IDENTITY_INCOMPLETE") {
        const missing =
          missingIdentityItems.length === 0
            ? ""
            : ` Còn thiếu: ${missingIdentityItems.join(", ")}.`;

        toast.error(`Hồ sơ định danh chưa đầy đủ.${missing}`);
        onOpenChange(false);
        return;
      }

      toast.error(getLandlordMutationErrorMessage(error));

      if (shouldRefetchLandlordApplicationOnError(error)) {
        onOpenChange(false);
        return;
      }

      throw error;
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (!mutation.isPending) onOpenChange(next);
      }}
      title={
        isApprove
          ? "Duyệt hồ sơ chủ trọ?"
          : "Phục hồi tài khoản chủ trọ?"
      }
      description={
        isApprove
          ? `Hồ sơ của ${userName} sẽ được duyệt và quyền chủ trọ được kích hoạt.`
          : `Tài khoản chủ trọ ${userName} sẽ được phục hồi về trạng thái đã xác minh.`
      }
      confirmLabel={isApprove ? "Duyệt hồ sơ" : "Phục hồi"}
      variant="primary"
      loading={mutation.isPending}
      onConfirm={handleConfirm}
    >
      {isApprove && !identityComplete ? (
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
            Hồ sơ định danh chưa đầy đủ
            {missingIdentityItems.length > 0
              ? ` (thiếu: ${missingIdentityItems.join(", ")})`
              : ""}
            . Hệ thống sẽ từ chối thao tác duyệt nếu hồ sơ vẫn chưa đầy đủ.
          </span>
        </div>
      ) : null}

      {!isApprove ? (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <span>
            Nhà đã ẩn sẽ không tự đăng lại. Chủ trọ cần gửi duyệt lại nếu muốn
            hiển thị nhà.
          </span>
        </div>
      ) : null}
    </ConfirmDialog>
  );
}
