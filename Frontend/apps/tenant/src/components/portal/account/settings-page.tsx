"use client";

import { Palette, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { useSession } from "@/hooks/use-session";
import { AppearanceSection } from "./appearance-section";
import { ChangePasswordDialog } from "./change-password-dialog";
import { ContactChangeDialog } from "./contact-change-dialog";
import { ContactVerifyDialog } from "./contact-verify-dialog";
import { DeleteAccountDialog } from "./delete-account-dialog";
import { ProfileSection } from "./profile-section";
import { SecuritySection } from "./security-section";
import { SettingsSection } from "./settings-section";

interface SubNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
}

const SUB_NAV: SubNavItem[] = [
  { id: "ho-so", label: "Hồ sơ", icon: UserRound },
  { id: "bao-mat", label: "Bảo mật", icon: ShieldCheck },
  { id: "giao-dien", label: "Giao diện", icon: Palette },
];

export function SettingsPage() {
  const { refetch } = useSession();
  const [contactDialog, setContactDialog] = useState<{
    channel: "sms" | "email";
    action: "change" | "verify";
  } | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cài đặt tài khoản"
        description="Quản lý hồ sơ, bảo mật và giao diện hiển thị của bạn."
      />

      <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:items-start lg:gap-6">
        <nav
          aria-label="Mục cài đặt"
          className="no-scrollbar -mx-1 overflow-x-auto lg:sticky lg:top-24 lg:mx-0 lg:overflow-visible"
        >
          <ul className="flex items-center gap-1 px-1 lg:flex-col lg:items-stretch lg:gap-1 lg:px-0">
            {SUB_NAV.map((item) => {
              const Icon = item.icon;

              return (
                <li key={item.id} className="shrink-0 lg:w-full">
                  <a
                    href={`#${item.id}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:h-10 lg:w-full lg:justify-start lg:rounded-lg"
                  >
                    <Icon className="size-4" aria-hidden />
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="mt-4 space-y-4 lg:mt-0">
          <SettingsSection
            id="ho-so"
            title="Hồ sơ cá nhân"
            description="Ảnh đại diện và thông tin liên hệ dùng để xác minh tài khoản."
          >
            <ProfileSection
              onContactAction={(channel, action) =>
                setContactDialog({ channel, action })
              }
            />
          </SettingsSection>

          <SettingsSection
            id="bao-mat"
            title="Bảo mật"
            description="Mật khẩu, thiết bị đang đăng nhập và quyền xoá tài khoản."
          >
            <SecuritySection
              onRequestDelete={() => setDeleteOpen(true)}
              onRequestChangePassword={() => setChangePasswordOpen(true)}
            />
          </SettingsSection>

          <SettingsSection
            id="giao-dien"
            title="Giao diện"
            description="Chọn chế độ sáng, tối hoặc theo cài đặt thiết bị."
          >
            <AppearanceSection />
          </SettingsSection>
        </div>
      </div>

      {contactDialog !== null && contactDialog.action === "change" && (
        <ContactChangeDialog
          key={`change-${contactDialog.channel}`}
          channel={contactDialog.channel}
          onClose={() => setContactDialog(null)}
          onConfirmed={() => {
            void refetch();
          }}
        />
      )}

      {contactDialog !== null && contactDialog.action === "verify" && (
        <ContactVerifyDialog
          key={`verify-${contactDialog.channel}`}
          channel={contactDialog.channel}
          onClose={() => setContactDialog(null)}
          onConfirmed={() => {
            void refetch();
          }}
        />
      )}

      {deleteOpen && (
        <DeleteAccountDialog onClose={() => setDeleteOpen(false)} />
      )}

      {changePasswordOpen && (
        <ChangePasswordDialog onClose={() => setChangePasswordOpen(false)} />
      )}
    </div>
  );
}
