import { env } from '../config/env';
import * as repository from '../repositories/public.repository';
import { appError } from '../utils/AppError';
import { resolveMediaUrls } from './media/media.service';

const toFavoriteRoom = async (
  row: Awaited<ReturnType<typeof repository.listFavoriteRooms>>[number],
  primaryImageUrl: string | null,
) => ({
  id: row.id,
  roomNumber: row.roomNumber,
  floor: row.floor,
  priceRoom: row.priceRoom,
  depositAmount: row.depositAmount,
  area: row.area,
  maxPeople: row.maxPeople,
  currentPeople: row.currentPeople,
  status: row.status,
  description: row.description,
  primaryImageUrl,
  house: {
    id: row.houseId,
    slug: row.houseSlug,
    name: row.houseName,
    location: {
      provinceCode: row.provinceCode,
      provinceName: row.provinceName,
      districtCode: row.districtCode,
      districtName: row.districtName,
      wardCode: row.wardCode,
      wardName: row.wardName,
    },
  },
});

export const listFavorites = async (userId: number) => {
  const rows = await repository.listFavoriteRooms(userId, env.public.includePartiallyRented);
  const roomIds = rows.map((row) => row.id);
  const images = roomIds.length === 0 ? [] : await repository.listRoomImagesForRooms(roomIds);
  const urls = await resolveMediaUrls(images.map((image) => image.mediaId));
  const primaryByRoom = new Map<number, string>();

  for (const image of images) {
    if (!primaryByRoom.has(image.roomId)) {
      const url = urls.get(image.mediaId);
      if (url !== undefined) primaryByRoom.set(image.roomId, url);
    }
  }

  return {
    rooms: await Promise.all(
      rows.map((row) => toFavoriteRoom(row, primaryByRoom.get(row.id) ?? null)),
    ),
  };
};

export const addFavorite = async (userId: number, roomId: number) => {
  const room = await repository.getPublicRoomById(roomId, env.public.includePartiallyRented);
  if (room === null) throw appError('ROOM_NOT_FOUND');

  await repository.addFavorite(userId, roomId);
  return { roomId, favorited: true };
};

export const removeFavorite = async (userId: number, roomId: number): Promise<void> => {
  await repository.removeFavorite(userId, roomId);
};
