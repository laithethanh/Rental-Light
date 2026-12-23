import { useSyncExternalStore } from "react";

let pendingHouseId: number | null = null;
const listeners = new Set<() => void>();

const notify = (): void => {
  for (const listener of listeners) listener();
};

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

const getSnapshot = (): number | null => pendingHouseId;
const getServerSnapshot = (): number | null => null;

export function markHouseNeedsReReview(houseId: number): void {
  if (pendingHouseId === houseId) return;
  pendingHouseId = houseId;
  notify();
}

export function clearHouseReReviewNotice(): void {
  if (pendingHouseId === null) return;
  pendingHouseId = null;
  notify();
}

export function useHouseReReviewNotice(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

const HOUSE_WORKSPACE_TABS = [
  "",
  "/rooms",
  "/services",
  "/assets",
  "/images",
  "/settings",
] as const;

export function isHouseWorkspacePath(pathname: string, houseId: number): boolean {
  const normalized = pathname.replace(/\/+$/, "");
  return HOUSE_WORKSPACE_TABS.some(
    (tab) => normalized === `/houses/${houseId}${tab}`,
  );
}
