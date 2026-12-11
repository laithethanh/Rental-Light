"use client";

import { useSyncExternalStore } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { useSession } from "@/hooks/use-session";
import { CurrentHomeSection } from "./current-home-section";
import { RecentBillsCard } from "./recent-bills-card";
import { RecentNotificationsCard } from "./recent-notifications-card";
import { Shortcuts } from "./shortcuts";
import { TodayActions } from "./today-actions";

const noopSubscribe = () => () => {};

function useMounted(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

function givenNameOf(fullName: string): string {
  const parts = fullName.trim().split(/\s+/);

  return parts[parts.length - 1] ?? fullName;
}

function greetingFor(hour: number): string {
  if (hour < 12) {
    return "Chào buổi sáng";
  }

  if (hour < 18) {
    return "Chào buổi chiều";
  }

  return "Chào buổi tối";
}

export function OverviewPage() {
  const { user } = useSession();
  const mounted = useMounted();

  const greeting = mounted ? greetingFor(new Date().getHours()) : "Xin chào";
  const name = user !== null ? givenNameOf(user.fullName) : "";
  const description = `${greeting}${name === "" ? "" : `, ${name}`}. Đây là tóm tắt nhanh về nơi ở và những việc cần chú ý.`;

  return (
    <div className="space-y-6 lg:space-y-8">
      <PageHeader title="Tổng quan" description={description} />
      <CurrentHomeSection />
      <TodayActions />
      <div className="grid gap-6 lg:grid-cols-2">
        <RecentBillsCard />
        <RecentNotificationsCard />
      </div>
      <Shortcuts />
    </div>
  );
}
