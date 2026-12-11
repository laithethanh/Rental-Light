import type { Metadata } from "next";
import { SettingsPage } from "@/components/portal/account/settings-page";

export const metadata: Metadata = {
  title: "Cài đặt tài khoản | NhàTrọ",
  description:
    "Quản lý hồ sơ cá nhân, bảo mật và giao diện hiển thị tài khoản người thuê.",
};

export default function SettingsRoutePage() {
  return <SettingsPage />;
}
