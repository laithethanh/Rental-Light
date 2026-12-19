import type { RoleAssignmentSummary } from "@repo/types";
import { ConfirmDialog, toast } from "@repo/ui";
import {
  getApiErrorCode,
  getUserMutationErrorMessage,
  useRevokeRoleMutation,
} from "../../lib/user-mutations";

export interface RevokeRoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number;
  userName: string;
  assignment: RoleAssignmentSummary | null;
}

export function RevokeRoleDialog({
  open,
  onOpenChange,
  userId,
  userName,
  assignment,
}: RevokeRoleDialogProps) {
  const mutation = useRevokeRoleMutation();

  const handleConfirm = async () => {
    if (assignment === null) return;

    try {
      await mutation.mutateAsync({ userId, assignmentId: assignment.id });
      toast.success(
        `Đã thu hồi vai trò ${assignment.roleDisplayName} khỏi ${userName}.`,
      );
    } catch (error) {
      const code = getApiErrorCode(error);
      toast.error(
        code === "LAST_ADMIN_PROTECTED"
          ? "Không thể thu hồi vai trò của quản trị viên cuối cùng."
          : getUserMutationErrorMessage(error),
      );
      throw error;
    }
  };

  return (
    <ConfirmDialog
      open={open && assignment !== null}
      onOpenChange={onOpenChange}
      title="Thu hồi vai trò?"
      description={
        assignment === null
          ? undefined
          : `Vai trò ${assignment.roleDisplayName} (${assignment.roleName}) sẽ bị thu hồi khỏi ${userName}. Các phiên đăng nhập của người dùng cũng sẽ bị thu hồi.`
      }
      confirmLabel="Thu hồi"
      variant="destructive"
      loading={mutation.isPending}
      onConfirm={handleConfirm}
    />
  );
}
