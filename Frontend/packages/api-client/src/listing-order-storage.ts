import type { ListingOrderType } from "@repo/types";

const STORAGE_PREFIX = "rental:listing-order:";

export interface StoredListingOrder {
  packageId: number;
  idempotencyKey: string;
  type: ListingOrderType;
}

function storageKey(listingId: number): string {
  return `${STORAGE_PREFIX}${listingId}`;
}

export function saveListingOrder(
  listingId: number,
  order: StoredListingOrder,
): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(storageKey(listingId), JSON.stringify(order));
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
}

export function getStoredListingOrder(
  listingId: number,
): StoredListingOrder | null {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.localStorage.getItem(storageKey(listingId));
    if (raw === null) return null;

    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;

    const candidate = parsed as Partial<Record<keyof StoredListingOrder, unknown>>;
    if (
      typeof candidate.packageId !== "number" ||
      typeof candidate.idempotencyKey !== "string" ||
      candidate.idempotencyKey.length === 0 ||
      (candidate.type !== "new" &&
        candidate.type !== "renew" &&
        candidate.type !== "boost")
    ) {
      return null;
    }

    return {
      packageId: candidate.packageId,
      idempotencyKey: candidate.idempotencyKey,
      type: candidate.type,
    };
  } catch {
    return null;
  }
}

export function clearStoredListingOrder(listingId: number): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.removeItem(storageKey(listingId));
  } catch {
    // Ignore storage errors.
  }
}
