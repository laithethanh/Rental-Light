import { extractValidationIssues } from "@repo/api-client";
import {
  Button,
  EmptyState,
  ErrorState,
  Modal,
  Select,
  Skeleton,
  TextField,
  toast,
} from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { adminApi } from "../../lib/admin-api";
import { adminKeys } from "../../lib/query-keys";
import {
  getUserMutationErrorMessage,
  useAssignRoleMutation,
} from "../../lib/user-mutations";

export interface AssignRoleDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userId: number;
  userName: string;
}

export function AssignRoleDialog({
  open,
  onOpenChange,
  userId,
  userName,
}: AssignRoleDialogProps) {
  const formId = useId();
  const mutation = useAssignRoleMutation();
  const [roleId, setRoleId] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [roleError, setRoleError] = useState<string | undefined>(undefined);
  const [expiresError, setExpiresError] = useState<string | undefined>(
    undefined,
  );

  const rolesQuery = useQuery({
    queryKey: adminKeys.roles(),
    queryFn: () => adminApi.listRoles(),
    enabled: open,
    staleTime: 60_000,
  });

  const resetForm = () => {
    setRoleId("");
    setExpiresAt("");
    setRoleError(undefined);
    setExpiresError(undefined);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && mutation.isPending) return;
    if (!next) resetForm();
    onOpenChange(next);
  };

  const roles = rolesQuery.data ?? [];
  const platformRoles = roles.filter((role) => role.scopeType === "platform");
  const selfRoles = roles.filter((role) => role.scopeType === "self");
  const canSubmit =
    !rolesQuery.isPending &&
    !rolesQuery.isError &&
    roles.length > 0 &&
    !mutation.isPending;

  const validate = (): boolean => {
    let valid = true;

    if (roleId.trim() === "") {
      setRoleError("Vui lòng chọn vai trò.");
      valid = false;
    } else {
      setRoleError(undefined);
    }

    if (expiresAt !== "") {
      const timestamp = new Date(expiresAt).getTime();

      if (Number.isNaN(timestamp) || timestamp <= Date.now()) {
        setExpiresError("Thời điểm hết hạn phải ở tương lai.");
        valid = false;
      } else {
        setExpiresError(undefined);
      }
    } else {
      setExpiresError(undefined);
    }

    return valid;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!validate()) return;

    const numericRoleId = Number(roleId);
    const selectedRole = roles.find((role) => role.id === numericRoleId);

    try {
      await mutation.mutateAsync({
        userId,
        roleId: numericRoleId,
        expiresAt: expiresAt === "" ? null : new Date(expiresAt).toISOString(),
      });

      toast.success(
        `Đã gán vai trò ${selectedRole?.displayName ?? `#${numericRoleId}`} cho ${userName}.`,
      );
      resetForm();
      onOpenChange(false);
    } catch (error) {
      const issues = extractValidationIssues(error);
      const expiryIssue = issues.find((issue) => issue.path === "expiresAt");
      const roleIssue = issues.find((issue) => issue.path === "roleId");

      if (expiryIssue !== undefined || roleIssue !== undefined) {
        if (expiryIssue !== undefined) setExpiresError(expiryIssue.message);
        if (roleIssue !== undefined) setRoleError(roleIssue.message);
        return;
      }

      toast.error(getUserMutationErrorMessage(error, "assignRole"));
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      closeOnBackdrop={!mutation.isPending}
      size="md"
      title="Gán vai trò"
      description={`Chọn vai trò cho ${userName}. Mỗi tài khoản chỉ giữ một vai trò đang hoạt động; vai trò cũ (nếu có) sẽ bị thu hồi.`}
      footer={
        <>
          <Button
            variant="outline"
            size="md"
            disabled={mutation.isPending}
            onClick={() => handleOpenChange(false)}
          >
            Huỷ
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            size="md"
            loading={mutation.isPending}
            disabled={!canSubmit}
          >
            Gán vai trò
          </Button>
        </>
      }
    >
      {rolesQuery.isError ? (
        <ErrorState
          title="Không thể tải danh sách vai trò"
          error={rolesQuery.error}
          onRetry={() => void rolesQuery.refetch()}
        />
      ) : rolesQuery.isPending ? (
        <div
          role="status"
          aria-label="Đang tải danh sách vai trò"
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton rounded="md" className="h-10 w-full" />
          </div>
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-28" />
            <Skeleton rounded="md" className="h-10 w-full" />
          </div>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            Đang tải danh sách vai trò…
          </p>
        </div>
      ) : roles.length === 0 ? (
        <EmptyState
          compact
          title="Chưa có vai trò"
          description="Chưa có vai trò nào để gán cho người dùng này."
        />
      ) : (
        <form
          id={formId}
          onSubmit={(event) => void handleSubmit(event)}
          className="space-y-4"
          noValidate
        >
          <Select
            label="Vai trò"
            value={roleId}
            required
            error={roleError}
            disabled={mutation.isPending}
            onChange={(event) => {
              setRoleId(event.target.value);
              setRoleError(undefined);
            }}
          >
            <option value="">Chọn vai trò…</option>
            {platformRoles.length > 0 ? (
              <optgroup label="Phạm vi toàn hệ thống (platform)">
                {platformRoles.map((role) => (
                  <option key={role.id} value={String(role.id)}>
                    {role.displayName} ({role.name})
                  </option>
                ))}
              </optgroup>
            ) : null}
            {selfRoles.length > 0 ? (
              <optgroup label="Phạm vi tự quản lý (self)">
                {selfRoles.map((role) => (
                  <option key={role.id} value={String(role.id)}>
                    {role.displayName} ({role.name})
                  </option>
                ))}
              </optgroup>
            ) : null}
          </Select>

          <TextField
            label="Hết hạn"
            type="datetime-local"
            optional
            value={expiresAt}
            error={expiresError}
            hint="Để trống nếu vai trò không giới hạn thời gian."
            disabled={mutation.isPending}
            onChange={(event) => {
              setExpiresAt(event.target.value);
              setExpiresError(undefined);
            }}
          />
        </form>
      )}
    </Modal>
  );
}
