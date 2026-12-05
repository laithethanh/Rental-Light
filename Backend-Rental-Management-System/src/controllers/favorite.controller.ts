import type { Request, Response } from 'express';
import * as favoriteService from '../services/favorite.service';
import { appError } from '../utils/AppError';
import { ApiResponse } from '../utils/ApiResponse';

const requireAuth = (req: Request) => {
  if (req.auth === undefined) throw appError('UNAUTHENTICATED');
  return req.auth;
};

const roomIdOf = (req: Request): number => Number(req.params.roomId);

export const listFavorites = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await favoriteService.listFavorites(auth.userId);
  ApiResponse.success(res, result, 'Lấy danh sách phòng yêu thích thành công.', 200);
};

export const addFavorite = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  const result = await favoriteService.addFavorite(auth.userId, roomIdOf(req));
  ApiResponse.success(res, result, 'Đã thêm phòng vào yêu thích.', 200);
};

export const removeFavorite = async (req: Request, res: Response): Promise<void> => {
  const auth = requireAuth(req);
  await favoriteService.removeFavorite(auth.userId, roomIdOf(req));
  res.status(204).end();
};
