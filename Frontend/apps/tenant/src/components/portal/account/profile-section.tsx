"use client";

import {
  BadgeCheck,
  Camera,
  Loader2,
  Mail,
  Phone,
  ShieldAlert,
  Trash2,
  UserRound,
} from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { getActionErrorMessage } from "@/lib/errors";
import { useImageCrop } from "@repo/ui";
import { useToast } from "@/components/providers/toast-provider";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/use-session";
import { GalleryLightbox } from "@/components/property/detail/gallery-lightbox";
import { updateMeSchema } from "@/lib/validation";
import { formatPhone } from "@/lib/format";
import { isSmsOtpEnabled } from "@/lib/sms-otp";
import { cn } from "@/lib/utils";
import {
  useDeleteAvatar,
  useUpdateProfile,
  useUploadAvatar,
} from "./mutations";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function VerifiedBadge({ verified }: { verified: boolean }) {
  if (!verified) {
    return (
      <span className="rounded-full bg-status-yellow-bg px-2 py-0.5 text-[11px] font-semibold text-status-yellow-fg">
        Chưa xác minh
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-status-green-bg px-2 py-0.5 text-[11px] font-semibold text-status-green-fg">
      <BadgeCheck className="size-3" aria-hidden />
      Đã xác minh
    </span>
  );
}

type ContactChannel = "sms" | "email";
type ContactAction = "change" | "verify";

interface ProfileSectionProps {
  onContactAction: (channel: ContactChannel, action: ContactAction) => void;
}

export function ProfileSection({ onContactAction }: ProfileSectionProps) {
  const { user, refetch } = useSession();
  const { toast } = useToast();
  const updateProfile = useUpdateProfile();
  const uploadAvatar = useUploadAvatar();
  const deleteAvatar = useDeleteAvatar();
  const { crop: cropImage, dialog: cropDialog } = useImageCrop();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const currentName = user?.fullName ?? "";
  const [fullName, setFullName] = useState(currentName);
  const [syncedName, setSyncedName] = useState(currentName);
  const [nameError, setNameError] = useState<string | undefined>();
  const [avatarViewerOpen, setAvatarViewerOpen] = useState(false);
  const [deleteAvatarConfirmOpen, setDeleteAvatarConfirmOpen] = useState(false);

  if (currentName !== syncedName) {
    setSyncedName(currentName);
    setFullName(currentName);
  }

  if (user === null) {
    return null;
  }

  const avatarUrl = user.avatar !== null && user.avatar !== "" ? user.avatar : null;
  const avatarBusy = uploadAvatar.isPending || deleteAvatar.isPending;
  const nameChanged = fullName.trim() !== user.fullName;

  const phoneVerified = user.phoneVerifiedAt !== null;
  const hasEmail = user.email !== null && user.email !== "";
  const emailVerified = user.emailVerifiedAt !== null;
  const unverifiedLabels = [
    phoneVerified || !isSmsOtpEnabled ? null : "số điện thoại",
    hasEmail && !emailVerified ? "email" : null,
  ].filter((label): label is string => label !== null);

  const handleSubmitName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = updateMeSchema.safeParse({ fullName: fullName.trim() });

    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message ?? "Họ tên không hợp lệ.");
      return;
    }

    setNameError(undefined);

    try {
      await updateProfile.mutateAsync(parsed.data);
      await refetch();
      toast({ title: "Đã cập nhật hồ sơ", variant: "success" });
    } catch (error) {
      toast({
        title: "Không cập nhật được hồ sơ",
        description: getActionErrorMessage(
          error,
          "Không thể cập nhật hồ sơ",
          "hồ sơ",
        ),
        variant: "error",
      });
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (file === undefined) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      toast({
        title: "Tệp không hợp lệ",
        description: "Vui lòng chọn ảnh PNG, JPG hoặc WEBP.",
        variant: "error",
      });
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      toast({
        title: "Ảnh quá lớn",
        description: "Ảnh đại diện cần nhỏ hơn 5MB.",
        variant: "error",
      });
      return;
    }

    try {
      const cropped = await cropImage(file, "avatar");
      if (cropped === null) return;
      await uploadAvatar.mutateAsync(cropped);
      await refetch();
      toast({ title: "Đã cập nhật ảnh đại diện", variant: "success" });
    } catch (error) {
      toast({
        title: "Không tải ảnh lên được",
        description: getActionErrorMessage(
          error,
          "Không thể cập nhật ảnh đại diện",
          "ảnh đại diện hoặc hồ sơ",
        ),
        variant: "error",
      });
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      await deleteAvatar.mutateAsync();
      await refetch();
      toast({ title: "Đã xoá ảnh đại diện", variant: "success" });
    } catch (error) {
      toast({
        title: "Không xoá được ảnh",
        description: getActionErrorMessage(
          error,
          "Không thể xoá ảnh đại diện",
          "ảnh đại diện hoặc hồ sơ",
        ),
        variant: "error",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          disabled={avatarUrl === null || avatarBusy}
          aria-label={avatarUrl === null ? "Chưa có ảnh đại diện" : "Xem ảnh đại diện"}
          title={avatarUrl === null ? undefined : "Nhấn để xem ảnh lớn"}
          onClick={() => {
            if (avatarUrl !== null) setAvatarViewerOpen(true);
          }}
          className="relative size-20 shrink-0 overflow-hidden rounded-full border border-border bg-secondary outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring enabled:cursor-zoom-in"
        >
          {avatarUrl !== null ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={`Ảnh đại diện của ${user.fullName}`}
              className="size-full object-cover"
              loading="lazy"
            />
          ) : (
            <span className="flex size-full items-center justify-center text-xl font-bold text-secondary-foreground">
              {initialsOf(user.fullName) || (
                <UserRound className="size-7" aria-hidden />
              )}
            </span>
          )}
          {avatarBusy && (
            <span className="absolute inset-0 flex items-center justify-center bg-background/60">
              <Loader2 className="size-5 animate-spin text-foreground" aria-hidden />
            </span>
          )}
        </button>

        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="sr-only"
              onChange={(event) => {
                void handleFileChange(event);
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-9 gap-1.5"
              disabled={avatarBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              <Camera className="size-4" aria-hidden />
              Đổi ảnh
            </Button>
            {user.avatar !== null && user.avatar !== "" && (
              <Button
                type="button"
                variant="destructive"
                size="lg"
                className="h-9 gap-1.5"
                disabled={avatarBusy}
                onClick={() => setDeleteAvatarConfirmOpen(true)}
              >
                <Trash2 className="size-4" aria-hidden />
                Xoá ảnh
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Ảnh PNG, JPG hoặc WEBP, tối đa 5MB.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmitName} noValidate className="space-y-2">
        <label htmlFor="profile-full-name" className="text-sm font-medium text-foreground">
          Họ và tên
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="min-w-0 flex-1">
            <input
              id="profile-full-name"
              type="text"
              value={fullName}
              onChange={(event) => {
                setFullName(event.target.value);

                if (nameError !== undefined) {
                  setNameError(undefined);
                }
              }}
              maxLength={255}
              aria-invalid={nameError !== undefined}
              aria-describedby={nameError !== undefined ? "profile-name-error" : undefined}
              className={cn(
                "h-10 w-full rounded-lg border border-border bg-surface-raised px-3 text-sm text-foreground transition-colors hover:bg-muted focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
                nameError !== undefined &&
                  "border-destructive focus-visible:ring-destructive/30",
              )}
            />
          </div>
          <Button
            type="submit"
            className="h-10 shrink-0"
            disabled={!nameChanged || updateProfile.isPending}
          >
            {updateProfile.isPending && (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            )}
            Lưu
          </Button>
        </div>
        {nameError !== undefined && (
          <p id="profile-name-error" role="alert" className="text-xs text-destructive">
            {nameError}
          </p>
        )}
      </form>

      {unverifiedLabels.length > 0 && (
        <div
          role="status"
          className="flex gap-2 rounded-xl border border-status-yellow-fg/30 bg-status-yellow-bg px-3.5 py-3 text-sm text-status-yellow-fg"
        >
          <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>
            <span className="font-semibold">
              {unverifiedLabels.join(" và ")} chưa được xác minh.
            </span>{" "}
            Vui lòng xác minh thông tin liên hệ trước khi có thể thay đổi.
          </p>
        </div>
      )}

      <div className="divide-y divide-border/60 rounded-xl border border-border">
        <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Phone className="size-3.5" aria-hidden />
              Số điện thoại
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
              {formatPhone(user.phone)}
              <VerifiedBadge verified={phoneVerified} />
            </p>
            {!phoneVerified && isSmsOtpEnabled && (
              <p className="mt-1 text-xs text-status-yellow-fg">
                Xác minh số điện thoại để có thể thay đổi.
              </p>
            )}
          </div>
          {isSmsOtpEnabled ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-9"
              onClick={() =>
                onContactAction("sms", phoneVerified ? "change" : "verify")
              }
            >
              {phoneVerified ? "Đổi SĐT" : "Xác minh SĐT"}
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Mail className="size-3.5" aria-hidden />
              Email
            </p>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
              {hasEmail ? (
                <>
                  <span className="break-all">{user.email}</span>
                  <VerifiedBadge verified={emailVerified} />
                </>
              ) : (
                <span className="text-muted-foreground">Chưa thêm email</span>
              )}
            </p>
            {hasEmail && !emailVerified && (
              <p className="mt-1 text-xs text-status-yellow-fg">
                Xác minh email để có thể thay đổi.
              </p>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-9"
            onClick={() =>
              onContactAction(
                "email",
                hasEmail && !emailVerified ? "verify" : "change",
              )
            }
          >
            {hasEmail && !emailVerified
              ? "Xác minh email"
              : hasEmail
                ? "Đổi email"
                : "Thêm email"}
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={deleteAvatarConfirmOpen}
        onOpenChange={setDeleteAvatarConfirmOpen}
        title="Xoá ảnh đại diện?"
        description="Ảnh đại diện hiện tại sẽ bị gỡ khỏi tài khoản của bạn."
        confirmLabel="Xoá ảnh"
        destructive
        loading={deleteAvatar.isPending}
        onConfirm={() => {
          void handleRemoveAvatar().finally(() => {
            setDeleteAvatarConfirmOpen(false);
          });
        }}
      />
      <GalleryLightbox
        open={avatarViewerOpen}
        onOpenChange={setAvatarViewerOpen}
        images={
          avatarUrl !== null
            ? [{ id: 0, url: avatarUrl, alt: `Ảnh đại diện của ${user.fullName}` }]
            : []
        }
        alt={`Ảnh đại diện của ${user.fullName}`}
        index={0}
        onIndexChange={() => {}}
      />
      {cropDialog}
    </div>
  );
}
