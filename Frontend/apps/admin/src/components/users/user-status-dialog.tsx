import { ConfirmDialog, toast } from "@repo/ui";
import {
  getApiErrorCode,
  getUserMutationErrorMessage,
  useUpdateUserStatusMutation,
  type UserAccountStatus,
} from "../../lib/user-mutations";

export interface UserStatusDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number;
  userName: string;
  targetStatus: UserAccountStatus;
}

export function UserStatusDialog({
  open,
  onOpenChange,
  userId,
  userName,
  targetStatus,
}: UserStatusDialogProps) {
  const mutation = useUpdateUserStatusMutation();
  const locking = targetStatus === "locked";

  const handleConfirm = async () => {
    try {
      await mutation.mutateAsync({ userId, status: targetStatus });
      toast.success(
        locking
          ? `Đã khoá tài khoản ${userName}.`
          : `Đã mở khoá tài khoản ${userName}.`,
      );
    } catch (error) {
      const code = getApiErrorCode(error);
      toast.error(
        code === "LAST_ADMIN_PROTECTED"
          ? "Không thể khoá quản trị viên cuối cùng."
          : getUserMutationErrorMessage(error),
      );
      throw error;
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={locking ? "Khoá tài khoản?" : "Mở khoá tài khoản?"}
      description={
        locking
          ? `Phiên đăng nhập hiện tại của ${userName} sẽ bị thu hồi. Bạn có chắc muốn khoá tài khoản này?`
          : `${userName} sẽ có thể đăng nhập và tiếp tục sử dụng tài khoản. Bạn có chắc muốn mở khoá?`
      }
      confirmLabel={locking ? "Khoá tài khoản" : "Mở khoá tài khoản"}
      variant={locking ? "destructive" : "primary"}
      loading={mutation.isPending}
      onConfirm={handleConfirm}
    />
  );
}
