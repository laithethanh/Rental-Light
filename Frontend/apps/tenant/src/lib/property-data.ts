import type { HouseDetail, RoomDetail } from "@repo/types";
import { cacheLife } from "next/cache";
import { API_BASE_URL } from "@/lib/public-data";

export type DetailResult<T> =
  | { status: "ok"; data: T }
  | { status: "not-found" }
  | { status: "error" };

interface Envelope<T> {
  success?: boolean;
  data?: T;
}

async function loadDetail<T>(path: string): Promise<DetailResult<T>> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { Accept: "application/json" },
    });

    if (response.status === 404) {
      return { status: "not-found" };
    }

    if (!response.ok) {
      return { status: "error" };
    }

    const body = (await response.json()) as Envelope<T>;

    if (body.success !== true || body.data === undefined) {
      return { status: "error" };
    }

    return { status: "ok", data: body.data };
  } catch {
    return { status: "error" };
  }
}

export async function getHouseDetail(
  slug: string,
): Promise<DetailResult<HouseDetail>> {
  "use cache";
  cacheLife("minutes");

  return loadDetail<HouseDetail>(`/public/houses/${encodeURIComponent(slug)}`);
}

export async function getRoomDetail(
  roomId: number,
): Promise<DetailResult<RoomDetail>> {
  "use cache";
  cacheLife("minutes");

  return loadDetail<RoomDetail>(`/public/rooms/${roomId}`);
}
