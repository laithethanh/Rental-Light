import { formatDateTime } from "@repo/formatters";
import type { ListingCategory } from "@repo/types";
import { ConfirmDialog, toast } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import {
  getListingModerationErrorMessage,
  shouldRefetchListingOnError,
  useApproveListingMutation,
  useRestoreListingMutation,
} from "../../lib/listing-moderation-mutations";
import { listingApi } from "../../lib/listing-api";

export type ListingConfirmKind = "approve" | "restore";

export interface ListingConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  listingId: number;
  listingTitle: string;
  kind: ListingConfirmKind;
  packageId?: number | null;
  category?: ListingCategory;
  imageWarning?: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function ListingConfirmDialog({
  open,
  onOpenChange,
  listingId,
  listingTitle,
  kind,
  packageId = null,
  category,
  imageWarning = null,
}: ListingConfirmDialogProps) {
  const approveMutation = useApproveListingMutation();
  const restoreMutation = useRestoreListingMutation();
  const isApprove = kind === "approve";
  const mutation = isApprove ? approveMutation : restoreMutation;

  const packageQuery = useQuery({
    queryKey: ["public", "listing-packages", category ?? "all"],
    queryFn: () => listingApi.packages(category),
    enabled: open && isApprove && packageId !== null && category !== undefined,
    staleTime: 0,
    gcTime: 0,
  });

  const matchedPackage =
    packageQuery.data?.packages.find((item) => item.id === packageId) ?? null;
  const expectedExpiresAt =
    matchedPackage === null || packageQuery.dataUpdatedAt === 0
      ? null
      : new Date(
          packageQuery.dataUpdatedAt +
            matchedPackage.durationDays * DAY_MS,
        );

  const handleConfirm = async () => {
    try {
      if (isApprove) {
        await approveMutation.mutateAsync({ listingId });
        toast.success(`Đã duyệt tin đăng "${listingTitle}".`);
        return;
      }

      const listing = await restoreMutation.mutateAsync({ listingId });

      toast.success(
        listing.status === "expired"
          ? `Đã bỏ ẩn tin đăng "${listingTitle}". Tin đã hết hạn nên chuyển sang trạng thái Hết hạn.`
          : `Đã bỏ ẩn tin đăng "${listingTitle}" và hiển thị công khai trở lại.`,
      );
    } catch (error) {
      toast.error(getListingModerationErrorMessage(error));

      if (shouldRefetchListingOnError(error)) {
        onOpenChange(false);
        return;
      }

      throw error;
    }
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isApprove ? "Duyệt tin đăng?" : "Bỏ ẩn tin đăng?"}
      description={
        isApprove
          ? `Tin "${listingTitle}" (#${listingId}) sẽ được duyệt và đăng công khai.`
          : `Tin "${listingTitle}" (#${listingId}) sẽ được bỏ ẩn.`
      }
      confirmLabel={isApprove ? "Duyệt tin" : "Bỏ ẩn"}
      variant="primary"
      loading={mutation.isPending}
      onConfirm={handleConfirm}
    >
      <div className="mt-3 space-y-2">
        {isApprove ? (
          <>
            {imageWarning !== null ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-border bg-status-yellow-bg px-3 py-2 text-xs leading-relaxed text-status-yellow-fg"
              >
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                <span>{imageWarning}</span>
              </div>
            ) : null}
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>
                Hệ thống sẽ kiểm tra trạng thái tin đăng trước khi duyệt và
                đăng công khai.
              </span>
            </div>
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>
                {packageQuery.isError ? (
                  <>
                    Không thể tải thông tin gói để tính ngày hết hạn dự kiến.
                    Hết hạn sẽ được tính lại theo thời hạn gói sau khi duyệt.
                  </>
                ) : (
                  <>
                    {expectedExpiresAt !== null && matchedPackage !== null ? (
                      <>
                        Dự kiến hết hạn:{" "}
                        <span className="font-medium text-foreground tabular-nums">
                          {formatDateTime(expectedExpiresAt)}
                        </span>{" "}
                        (sau {matchedPackage.durationDays} ngày).{" "}
                      </>
                    ) : null}
                    Hết hạn tính lại theo thời hạn gói.
                  </>
                )}
              </span>
            </div>
          </>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span>
              Nếu{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
                expiresAt
              </code>{" "}
              đã qua, tin sẽ chuyển{" "}
              <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px] text-foreground">
                expired
              </code>
              .
            </span>
          </div>
        )}
      </div>
    </ConfirmDialog>
  );
}
