import { ConfirmDialog, toast } from "@repo/ui";
import {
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
          ? `Đã khóa tài khoản ${userName}.`
          : `Đã mở khóa tài khoản ${userName}.`,
      );
    } catch (error) {
      toast.error(getUserMutationErrorMessage(error, "updateStatus"));
      throw error;
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={locking ? "Khóa tài khoản?" : "Mở khóa tài khoản?"}
      description={
        locking
          ? `Phiên đăng nhập hiện tại của ${userName} sẽ bị thu hồi. Bạn có chắc muốn khóa tài khoản này?`
          : `${userName} sẽ có thể đăng nhập và tiếp tục sử dụng tài khoản. Bạn có chắc muốn mở khóa?`
      }
      confirmLabel={locking ? "Khóa tài khoản" : "Mở khóa tài khoản"}
      variant={locking ? "destructive" : "primary"}
      loading={mutation.isPending}
      onConfirm={handleConfirm}
    />
  );
}
